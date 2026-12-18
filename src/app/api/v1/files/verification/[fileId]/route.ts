import { NextResponse } from "next/server";
import { z } from "zod";

import { auth } from "@/lib/auth";
import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";
import { resolveTrustedOrigins } from "@/lib/safe-action";
import { getSupabaseStorageConfig } from "@/lib/storage/supabase-storage-config";

import {
  createVerificationStorageAdapter,
  VerificationStorageError,
} from "../storage";

interface RouteContext {
  params: Promise<{ fileId: string }>;
}

const storage = createVerificationStorageAdapter({
  getStorageConfig: getSupabaseStorageConfig,
  allowLocalFallback: true,
});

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

  if (!storage.isConfigured()) {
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

  let bytes: Uint8Array;

  try {
    bytes = await storage.downloadFile(file.storageKey);
  } catch (error) {
    if (error instanceof VerificationStorageError && error.status === 404) {
      logger.error(
        {
          component: "verification-download",
          actorId: user.id,
          storageStatus: error.status,
        },
        "Verification file object was unavailable",
      );

      return errorResponse(404, "NOT_FOUND", "Berkas tidak ditemukan.");
    }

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

  let extension = "jpg";

  if (file.mimeType === "application/pdf") {
    extension = "pdf";
  } else if (file.mimeType === "image/png") {
    extension = "png";
  }

  return new Response(Buffer.from(bytes), {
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

  const allowedOrigins = resolveTrustedOrigins();

  return (
    allowedOrigins.includes(origin) ||
    (process.env.NODE_ENV !== "production" &&
      origin === new URL(request.url).origin)
  );
};

const deleteOwnedUnattachedFile = async ({
  fileId,
  userId,
}: {
  fileId: string;
  userId: string;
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

    await storage.removeFile(file.storage_key);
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

  if (!storage.isConfigured()) {
    return errorResponse(
      503,
      "STORAGE_UNAVAILABLE",
      "Supabase Storage belum dikonfigurasi di server. Periksa SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY, lalu restart aplikasi.",
    );
  }

  let deleteResult: "deleted" | "not-found" | "attached";

  try {
    deleteResult = await deleteOwnedUnattachedFile({
      fileId,
      userId: user.id,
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
