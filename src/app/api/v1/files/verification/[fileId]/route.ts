import { NextResponse } from "next/server";
import { z } from "zod";

import { auth } from "@/lib/auth";
import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

interface RouteContext {
  params: Promise<{ fileId: string }>;
}

const errorResponse = (status: number, code: string, message: string) =>
  NextResponse.json({ error: { code, message } }, { status });

export const GET = async (request: Request, context: RouteContext) => {
  const session = await auth.api.getSession({ headers: request.headers });

  if (session === null) {
    return errorResponse(401, "UNAUTHENTICATED", "Silakan login terlebih dahulu.");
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

  const storageUrl = process.env.STORAGE_URL;
  const serviceKey = process.env.STORAGE_SERVICE_KEY;

  if (!storageUrl || !serviceKey) {
    logger.error(
      { component: "verification-download", actorId: user.id },
      "Storage configuration is missing"
    );
    return errorResponse(503, "STORAGE_UNAVAILABLE", "Penyimpanan berkas sementara tidak tersedia.");
  }

  let storageResponse: Response;

  try {
    const encodedKey = file.storageKey
      .split("/")
      .map((segment) => encodeURIComponent(segment))
      .join("/");

    storageResponse = await fetch(
      `${storageUrl.replace(/\\/+$/u, "")}/storage/v1/object/authenticated/private-verification/${encodedKey}`,
      {
        headers: {
          Authorization: `Bearer ${serviceKey}`,
          apikey: serviceKey,
        },
        cache: "no-store",
      }
    );
  } catch (error) {
    logger.error(
      {
        component: "verification-download",
        actorId: user.id,
        errorName: error instanceof Error ? error.name : "UnknownError",
      },
      "Verification file download failed"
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
      "Verification file object was unavailable"
    );
    return errorResponse(404, "NOT_FOUND", "Berkas tidak ditemukan.");
  }

  const extension = file.mimeType === "application/pdf"
    ? "pdf"
    : file.mimeType === "image/png"
      ? "png"
      : "jpg";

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


export const DELETE = async (request: Request, context: RouteContext) => {
  const session = await auth.api.getSession({ headers: request.headers });

  if (session === null) {
    return errorResponse(401, "UNAUTHENTICATED", "Silakan login terlebih dahulu.");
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

  const origin = request.headers.get("origin");
  const requestUrl = new URL(request.url);
  const allowedOrigins = new Set(
    [process.env.APP_URL, ...(process.env.TRUSTED_ORIGINS ?? "").split(",")]
      .map((value) => value?.trim())
      .filter((value): value is string => Boolean(value))
      .map((value) => {
        try {
          return new URL(value).origin;
        } catch {
          return null;
        }
      })
      .filter((value): value is string => value !== null)
  );

  if (
    origin === null ||
    (!allowedOrigins.has(origin) &&
      !(process.env.NODE_ENV !== "production" && origin === requestUrl.origin))
  ) {
    return errorResponse(403, "INVALID_ORIGIN", "Sumber permintaan tidak sah.");
  }
  const file = await prisma.verificationFile.findUnique({
    where: { id: fileId },
    select: {
      id: true,
      ownerUserId: true,
      storageKey: true,
      submissionFiles: { select: { submissionId: true }, take: 1 },
    },
  });

  if (file === null || file.ownerUserId !== user.id) {
    return errorResponse(404, "NOT_FOUND", "Berkas tidak ditemukan.");
  }

  if (file.submissionFiles.length > 0) {
    return errorResponse(
      409,
      "FILE_ALREADY_ATTACHED",
      "Berkas yang sudah menjadi bagian pengajuan tidak dapat dihapus."
    );
  }

  const storageUrl = process.env.STORAGE_URL;
  const serviceKey = process.env.STORAGE_SERVICE_KEY;

  if (!storageUrl || !serviceKey) {
    return errorResponse(503, "STORAGE_UNAVAILABLE", "Penyimpanan berkas sementara tidak tersedia.");
  }

  let storageResponse: Response;

  try {
    storageResponse = await fetch(
      `${storageUrl.replace(/\\/+$/u, "")}/storage/v1/object/private-verification`,
      {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${serviceKey}`,
          apikey: serviceKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ prefixes: [file.storageKey] }),
        cache: "no-store",
      }
    );
  } catch {
    return errorResponse(503, "STORAGE_UNAVAILABLE", "Berkas gagal dihapus dari penyimpanan.");
  }

  if (!storageResponse.ok) {
    logger.error(
      { component: "verification-upload", actorId: user.id, fileId },
      "Unattached verification file removal failed"
    );
    return errorResponse(503, "STORAGE_UNAVAILABLE", "Berkas gagal dihapus dari penyimpanan.");
  }

  await prisma.verificationFile.delete({ where: { id: fileId } });

  return NextResponse.json(
    { data: { fileId, deleted: true } },
    { headers: { "Cache-Control": "no-store, private" } }
  );
};
