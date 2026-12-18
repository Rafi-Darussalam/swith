import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { reconcileRequesterFreeRequestExpiry } from "@/modules/free-request/free-request-prisma-adapter";

const NO_STORE_CACHE_CONTROL = "no-store, private";
const listingIdSchema = z.uuid();

const jsonError = (status: number, code: string, message: string) =>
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
        401,
        "UNAUTHENTICATED",
        "Silakan login terlebih dahulu.",
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { role: true },
    });

    if (user === null) {
      return jsonError(
        401,
        "UNAUTHENTICATED",
        "Sesi tidak valid. Silakan login kembali.",
      );
    }

    if (user.role !== "peminta") {
      return jsonError(
        403,
        "FORBIDDEN",
        "Status permintaan hanya tersedia untuk akun Peminta.",
      );
    }

    const { id } = await context.params;
    const parsedId = listingIdSchema.safeParse(id);

    if (!parsedId.success) {
      return jsonError(400, "VALIDATION_ERROR", "ID barang tidak valid.");
    }

    const listing = await prisma.listing.findFirst({
      where: {
        id: parsedId.data,
        status: "active",
        listingType: "free",
      },
      select: { id: true },
    });

    if (listing === null) {
      return jsonError(
        404,
        "NOT_FOUND",
        "Barang gratis tidak ditemukan atau sudah tidak tersedia.",
      );
    }

    const serverNow = new Date();
    await reconcileRequesterFreeRequestExpiry(session.user.id, serverNow);

    const record = await prisma.freeRequest.findFirst({
      where: {
        listingId: listing.id,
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
            cooldownEndsAt !== null && cooldownEndsAt > serverNow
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
      500,
      "INTERNAL_ERROR",
      "Gagal memuat status permintaan. Silakan coba lagi.",
    );
  }
};
