import { createHash, randomUUID } from "node:crypto";

import { NextResponse } from "next/server";

import { auth } from "@/lib/auth";
import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

const MAX_FILE_SIZE_BYTES = 4 * 1024 * 1024;
const RATE_LIMIT_MAX_HITS = 10;
const RATE_LIMIT_WINDOW_MINUTES = 10;
const ALLOWED_ORIGINS = new Set(
  [process.env.APP_URL, ...(process.env.TRUSTED_ORIGINS ?? "").split(",")]
    .map((origin) => origin?.trim())
    .filter((origin): origin is string => Boolean(origin))
    .map((origin) => {
      try {
        return new URL(origin).origin;
      } catch {
        return null;
      }
    })
    .filter((origin): origin is string => origin !== null)
);

type AcceptedFile = {
  mimeType: "image/jpeg" | "image/png" | "application/pdf";
  extension: "jpg" | "png" | "pdf";
};

const detectFileType = (bytes: Buffer): AcceptedFile | null => {
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return { mimeType: "image/jpeg", extension: "jpg" };
  }

  if (
    bytes.length >= 8 &&
    bytes.subarray(0, 8).equals(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    )
  ) {
    return { mimeType: "image/png", extension: "png" };
  }

  if (bytes.subarray(0, 5).toString("ascii") === "%PDF-") {
    return { mimeType: "application/pdf", extension: "pdf" };
  }

  return null;
};

const errorResponse = (status: number, code: string, message: string) =>
  NextResponse.json({ error: { code, message } }, { status });

const uploadToStorage = async (
  storageUrl: string,
  serviceKey: string,
  storageKey: string,
  bytes: Buffer,
  mimeType: string
) =>
  await fetch(
    `${storageUrl.replace(/\/+$/u, "")}/storage/v1/object/private-verification/${storageKey}`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${serviceKey}`,
        apikey: serviceKey,
        "Content-Type": mimeType,
        "x-upsert": "false",
      },
      body: new Uint8Array(bytes),
      cache: "no-store",
    }
  );

const removeFromStorage = async (
  storageUrl: string,
  serviceKey: string,
  storageKey: string
) => {
  await fetch(
    `${storageUrl.replace(/\/+$/u, "")}/storage/v1/object/private-verification`,
    {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${serviceKey}`,
        apikey: serviceKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ prefixes: [storageKey] }),
      cache: "no-store",
    }
  );
};

export const POST = async (request: Request) => {
  const origin = request.headers.get("origin");
  const requestUrl = new URL(request.url);

  if (
    origin === null ||
    (!ALLOWED_ORIGINS.has(origin) &&
      !(process.env.NODE_ENV !== "production" &&
        origin === requestUrl.origin))
  ) {
    return errorResponse(403, "INVALID_ORIGIN", "Sumber permintaan tidak sah.");
  }

  const session = await auth.api.getSession({
    headers: request.headers,
  });

  if (session === null) {
    return errorResponse(401, "UNAUTHENTICATED", "Silakan login terlebih dahulu.");
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, role: true },
  });

  if (user?.role !== "pemasok") {
    return errorResponse(403, "FORBIDDEN", "Hanya Pemasok yang dapat mengunggah berkas.");
  }

  const supplierProfile = await prisma.supplierProfile.findUnique({
    where: { userId: user.id },
    select: {
      verificationStatus: true,
      submissions: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { status: true },
      },
    },
  });

  const latestSubmission = supplierProfile?.submissions[0];

  if (
    supplierProfile?.verificationStatus === "verified" ||
    latestSubmission?.status === "pending"
  ) {
    return errorResponse(
      409,
      "INVALID_STATE_TRANSITION",
      "Berkas tidak dapat diunggah pada status profil saat ini."
    );
  }

  const storageUrl = process.env.STORAGE_URL;
  const serviceKey = process.env.STORAGE_SERVICE_KEY;

  if (!storageUrl || !serviceKey) {
    logger.error(
      { component: "verification-upload", actorId: user.id },
      "Storage configuration is missing"
    );
    return errorResponse(
      503,
      "STORAGE_UNAVAILABLE",
      "Layanan unggah berkas belum dikonfigurasi."
    );
  }

  const rateLimitRows = await prisma.$queryRaw<{ hit_count: number }[]>\`
    INSERT INTO "rate_limit_buckets" ("bucket_key", "hit_count", "window_ends_at", "updated_at")
    VALUES (${`verification-upload:user:${user.id}`}, 1, NOW() + INTERVAL '10 minutes', NOW())
    ON CONFLICT ("bucket_key") DO UPDATE
    SET
      "hit_count" = CASE
        WHEN "rate_limit_buckets"."window_ends_at" <= NOW() THEN 1
        ELSE "rate_limit_buckets"."hit_count" + 1
      END,
      "window_ends_at" = CASE
        WHEN "rate_limit_buckets"."window_ends_at" <= NOW()
          THEN NOW() + INTERVAL '10 minutes'
        ELSE "rate_limit_buckets"."window_ends_at"
      END,
      "updated_at" = NOW()
    RETURNING "hit_count"
  \`;

  const hitCount = rateLimitRows[0]?.hit_count ?? RATE_LIMIT_MAX_HITS + 1;

  if (hitCount > RATE_LIMIT_MAX_HITS) {
    return NextResponse.json(
      {
        error: {
          code: "RATE_LIMITED",
          message: "Batas unggah tercapai. Coba lagi dalam beberapa menit.",
        },
      },
      {
        status: 429,
        headers: { "Retry-After": String(RATE_LIMIT_WINDOW_MINUTES * 60) },
      }
    );
  }

  let formData: FormData;

  try {
    formData = await request.formData();
  } catch {
    return errorResponse(400, "VALIDATION_ERROR", "Form unggahan tidak valid.");
  }

  const file = formData.get("file");

  if (!(file instanceof File)) {
    return errorResponse(400, "VALIDATION_ERROR", "Berkas wajib disertakan.");
  }

  if (file.size === 0 || file.size > MAX_FILE_SIZE_BYTES) {
    return errorResponse(400, "VALIDATION_ERROR", "Ukuran berkas harus 1 byte sampai 4 MB.");
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  const detectedType = detectFileType(bytes);

  if (detectedType === null) {
    return errorResponse(
      400,
      "VALIDATION_ERROR",
      "Isi berkas harus berupa JPG, PNG, atau PDF yang valid."
    );
  }

  const storageKey = `${randomUUID()}.${detectedType.extension}`;
  const fileId = randomUUID();
  const sha256Hash = createHash("sha256").update(bytes).digest("hex");

  let storageResponse: Response;

  try {
    storageResponse = await uploadToStorage(
      storageUrl,
      serviceKey,
      storageKey,
      bytes,
      detectedType.mimeType
    );
  } catch {
    return errorResponse(503, "STORAGE_UNAVAILABLE", "Gagal menghubungi penyimpanan berkas.");
  }

  if (!storageResponse.ok) {
    logger.error(
      {
        component: "verification-upload",
        actorId: user.id,
        storageStatus: storageResponse.status,
      },
      "Verification file storage upload failed"
    );
    return errorResponse(503, "STORAGE_UNAVAILABLE", "Berkas gagal disimpan.");
  }

  try {
    await prisma.verificationFile.create({
      data: {
        id: fileId,
        ownerUserId: user.id,
        storageKey,
        mimeType: detectedType.mimeType,
        sizeBytes: bytes.byteLength,
        sha256Hash,
      },
    });
  } catch (error) {
    try {
      await removeFromStorage(storageUrl, serviceKey, storageKey);
    } catch {
      logger.error(
        { component: "verification-upload", actorId: user.id, fileId },
        "Orphaned verification object cleanup failed"
      );
    }

    logger.error(
      {
        component: "verification-upload",
        actorId: user.id,
        errorName: error instanceof Error ? error.name : "UnknownError",
      },
      "Verification file metadata insert failed"
    );
    return errorResponse(500, "INTERNAL_ERROR", "Berkas gagal disimpan.");
  }

  return NextResponse.json(
    {
      data: {
        fileId,
        mimeType: detectedType.mimeType,
        sizeBytes: bytes.byteLength,
      },
    },
    { status: 201, headers: { "Cache-Control": "no-store, private" } }
  );
};
