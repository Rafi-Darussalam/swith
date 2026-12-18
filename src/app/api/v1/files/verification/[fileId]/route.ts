import { NextResponse } from "next/server";
import { z } from "zod";

import { auth } from "@/lib/auth";
import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";
import { getSupabaseStorageConfig } from "@/lib/storage/supabase-storage-config";

interface RouteContext {
  params: Promise<{ fileId: string }>;
}

const errorResponse = (status: number, code: string, message: string) =>
  NextResponse.json({ error: { code, message } }, { status });

export const GET = async (request: Request, context: RouteContext) => {
  const session = await auth.api.getSession({ headers: request.headers });

  if (session === null) {
    return errorResponse(
      401,
      "UNAUTHENTICATED",
      "Silakan login terlebih dahulu.",
    );
  }

  const { fileId } = await context.params;

  if (!z.uuid().safeParse(fileId).success) {
    return errorResponse(404, "NOT_FOUND", "Berkas tidak ditemukan.");
  }

  const file = await prisma.verificationFile.findUnique({
    where: { id: fileId },
    select: {
      ownerUserId: true,
      storageKey: true,
      mimeType: true,
    },
  });

  if (file === null) {
    return errorResponse(404, "NOT_FOUND", "Berkas tidak ditemukan.");
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, role: true },
  });

  if (
    user === null ||
    (user.role !== "admin" && file.ownerUserId !== user.id)
  ) {
    return errorResponse(404, "NOT_FOUND", "Berkas tidak ditemukan.");
  }

  const storageConfig = getSupabaseStorageConfig();

  if (storageConfig === null) {
    logger.error(
      { component: "verification-download", actorId: user.id },
      "Storage configuration is missing",
    );

    return errorResponse(
      503,
      "STORAGE_UNAVAILABLE",
      "Supabase Storage belum dikonfigurasi di server. Periksa SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY, lalu restart aplikasi.",
    );
  }

  const { url: storageUrl, serviceRoleKey: serviceKey } = storageConfig;
  let storageResponse: Response;

  try {
    const encodedKey = file.storageKey
      .split("/")
      .map((segment) => encodeURIComponent(segment))
      .join("/");

    storageResponse = await fetch(
      `${storageUrl.replace(/\/+$/u, "")}/storage/v1/object/authenticated/private-verification/${encodedKey}`,
      {
        headers: {
          Authorization: `Bearer ${serviceKey}`,
          apikey: serviceKey,
        },
        cache: "no-store",
      },
    );
  } catch (error) {
    logger.error(
      {
        component: "verification-download",
        actorId: user.id,
        errorName: error instanceof Error ? error.name : "UnknownError",
      },
      "Verification file download failed",
    );

    return errorResponse(503, "STORAGE_UNAVAILABLE", "Berkas gagal diambil.");
  }

  if (!storageResponse.ok || storageResponse.body === null) {
    logger.error(
      {
        component: "verification-download",
        actorId: user.id,
        storageStatus: storageResponse.status,
      },
      "Verification file object was unavailable",
    );

    return errorResponse(404, "NOT_FOUND", "Berkas tidak ditemukan.");
  }

  let extension = "jpg";

  if (file.mimeType === "application/pdf") {
    extension = "pdf";
  } else if (file.mimeType === "image/png") {
    extension = "png";
  }

  return new Response(storageResponse.body, {
    status: 200,
    headers: {
      "Content-Type": file.mimeType,
      "Content-Disposition": `attachment; filename="verification-${fileId}.${extension}"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store, private",
    },
  });
};

const isAllowedOrigin = (request: Request) => {
  const origin = request.headers.get("origin");

  if (origin === null) {
    return false;
  }

  const allowedOrigins = new Set<string>();

  for (const value of [
    process.env.APP_URL,
    ...(process.env.TRUSTED_ORIGINS ?? "").split(","),
  ]) {
    if (value === undefined || value.trim().length === 0) {
      continue;
    }

    try {
      allowedOrigins.add(new URL(value.trim()).origin);
    } catch {
      continue;
    }
  }

  return (
    allowedOrigins.has(origin) ||
    (process.env.NODE_ENV !== "production" &&
      origin === new URL(request.url).origin)
  );
};

const deleteOwnedUnattachedFile = async ({
  fileId,
  userId,
  storageUrl,
  serviceKey,
}: {
  fileId: string;
  userId: string;
  storageUrl: string;
  serviceKey: string;
}) =>
  await prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<
      {
        id: string;
        owner_user_id: string;
        storage_key: string;
      }[]
    >`
      SELECT "id", "owner_user_id", "storage_key"
      FROM "verification_files"
      WHERE "id" = ${fileId}::uuid
      FOR UPDATE
    `;

    const [file] = rows;

    if (file === undefined || file.owner_user_id !== userId) {
      return "not-found" as const;
    }

    const linkedFile = await tx.submissionFile.findFirst({
      where: { fileId },
      select: { fileId: true },
    });

    if (linkedFile !== null) {
      return "attached" as const;
    }

    const storageObjectUrl = new URL(
      "/storage/v1/object/private-verification",
      storageUrl,
    );

    const storageResponse = await fetch(storageObjectUrl, {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${serviceKey}`,
        apikey: serviceKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ prefixes: [file.storage_key] }),
      cache: "no-store",
    });

    if (!storageResponse.ok) {
      throw new Error("Storage object deletion failed");
    }

    await tx.verificationFile.delete({ where: { id: fileId } });

    return "deleted" as const;
  });

export const DELETE = async (request: Request, context: RouteContext) => {
  const session = await auth.api.getSession({ headers: request.headers });

  if (session === null) {
    return errorResponse(
      401,
      "UNAUTHENTICATED",
      "Silakan login terlebih dahulu.",
    );
  }

  const { fileId } = await context.params;

  if (!z.uuid().safeParse(fileId).success) {
    return errorResponse(404, "NOT_FOUND", "Berkas tidak ditemukan.");
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, role: true },
  });

  if (user === null || user.role !== "pemasok") {
    return errorResponse(403, "FORBIDDEN", "Akses ditolak.");
  }

  if (!isAllowedOrigin(request)) {
    return errorResponse(403, "INVALID_ORIGIN", "Sumber permintaan tidak sah.");
  }

  const storageConfig = getSupabaseStorageConfig();

  if (storageConfig === null) {
    return errorResponse(
      503,
      "STORAGE_UNAVAILABLE",
      "Supabase Storage belum dikonfigurasi di server. Periksa SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY, lalu restart aplikasi.",
    );
  }

  const { url: storageUrl, serviceRoleKey: serviceKey } = storageConfig;
  let deleteResult: "deleted" | "not-found" | "attached";

  try {
    deleteResult = await deleteOwnedUnattachedFile({
      fileId,
      userId: user.id,
      storageUrl,
      serviceKey,
    });
  } catch (error) {
    logger.error(
      {
        component: "verification-upload",
        actorId: user.id,
        fileId,
        errorName: error instanceof Error ? error.name : "UnknownError",
      },
      "Unattached verification file removal failed",
    );

    return errorResponse(
      503,
      "STORAGE_UNAVAILABLE",
      "Berkas gagal dihapus dari penyimpanan.",
    );
  }

  if (deleteResult === "not-found") {
    return errorResponse(404, "NOT_FOUND", "Berkas tidak ditemukan.");
  }

  if (deleteResult === "attached") {
    return errorResponse(
      409,
      "FILE_ALREADY_ATTACHED",
      "Berkas yang sudah menjadi bagian pengajuan tidak dapat dihapus.",
    );
  }

  return NextResponse.json(
    { data: { fileId, deleted: true } },
    { headers: { "Cache-Control": "no-store, private" } },
  );
};
