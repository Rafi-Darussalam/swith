import { NextResponse, type NextRequest } from "next/server";

import { Prisma } from "@/generated/prisma/client";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const NO_STORE_CACHE_CONTROL = "no-store, private";
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

const jsonError = (code: string, message: string, status: number) =>
  NextResponse.json(
    { error: { code, message } },
    { status, headers: { "Cache-Control": NO_STORE_CACHE_CONTROL } },
  );

export const GET = async (
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) => {
  try {
    const session = await auth.api.getSession({ headers: request.headers });

  if (session === null) {
    return jsonError(
      "UNAUTHENTICATED",
      "Silakan login terlebih dahulu.",
      401,
    );
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true },
  });

  if (user?.role !== "peminta") {
    return jsonError(
      "FORBIDDEN",
      "Status permintaan hanya tersedia untuk akun Peminta.",
      403,
    );
  }

  const { id } = await context.params;
  if (!UUID_PATTERN.test(id)) {
    return jsonError("VALIDATION_ERROR", "ID barang tidak valid.", 400);
  }

    const now = new Date();
    const record = await prisma.$transaction(async (tx) => {
      const expiredRows = await tx.$queryRaw<
        { id: string; requester_user_id: string; listing_title_snapshot: string }[]
      >(Prisma.sql`
        SELECT "id", "requester_user_id", "listing_title_snapshot"
        FROM "free_requests"
        WHERE "listing_id" = ${id}::uuid
          AND "requester_user_id" = ${session.user.id}
          AND "status" = 'pending'
          AND "expires_at" <= ${now}
        ORDER BY "id"
        FOR UPDATE
      `);

      if (expiredRows.length > 0) {
        const expiredIds = expiredRows.map((row) => row.id);
        await tx.freeRequest.updateMany({
          where: { id: { in: expiredIds }, status: "pending" },
          data: { status: "expired", decidedAt: now },
        });
        await tx.freeRequestStatusHistory.createMany({
          data: expiredIds.map((requestId) => ({
            freeRequestId: requestId,
            actorType: "system" as const,
            actorUserId: null,
            fromStatus: "pending" as const,
            toStatus: "expired" as const,
            systemReason: "request_expired",
          })),
        });
        await tx.notification.createMany({
          data: expiredRows.map((row) => ({
            recipientUserId: row.requester_user_id,
            category: "free_request_expired",
            entityType: "free_request",
            entityId: row.id,
            dedupKey: "free_request:" + row.id + ":expired",
            title: "Permintaan Kedaluwarsa",
            body:
              "Permintaan untuk " +
              row.listing_title_snapshot +
              " kedaluwarsa setelah 14 hari.",
          })),
          skipDuplicates: true,
        });
      }

      return await tx.freeRequest.findFirst({
        where: {
          listingId: id,
          requesterUserId: session.user.id,
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: {
          id: true,
          quantity: true,
          status: true,
          cancelledAt: true,
        },
      });
    });

    const cooldownEndsAt =
      record?.status === "cancelled" && record.cancelledAt !== null
        ? new Date(record.cancelledAt.getTime() + 10 * 60 * 1000)
        : null;

    return NextResponse.json(
      {
        data: {
          hasActiveRequest:
            record?.status === "pending" || record?.status === "approved",
          requestId: record?.id ?? null,
          status: record?.status ?? null,
          requestedQuantity: record?.quantity ?? null,
          cooldownEndsAt:
            cooldownEndsAt !== null && cooldownEndsAt > now
              ? cooldownEndsAt.toISOString()
              : null,
        },
      },
      {
        status: 200,
        headers: { "Cache-Control": NO_STORE_CACHE_CONTROL },
      },
    );
  } catch {
    return jsonError(
      "INTERNAL_ERROR",
      "Gagal memuat status permintaan. Silakan coba lagi.",
      500,
    );
  }
};
