import { NextResponse } from "next/server";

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
      "Content-Length": storageResponse.headers.get("content-length") ?? "",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store, private",
    },
  });
};
