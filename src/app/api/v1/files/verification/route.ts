import { createHash, randomUUID } from "node:crypto";

import { NextResponse } from "next/server";

import { auth } from "@/lib/auth";
import { logger } from "@/lib/logger";
import { buildIpRateLimitKey, checkRateLimit } from "@/lib/rate-limit";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

const MAX_FILE_SIZE_BYTES = 4 * 1024 * 1024;
const RATE_LIMIT_MAX_HITS = 10;
const RATE_LIMIT_WINDOW_SECONDS = 10 * 60;

interface AcceptedFile {
  mimeType: "image/jpeg" | "image/png" | "application/pdf";
  extension: "jpg" | "png" | "pdf";
}

const errorResponse = (status: number, code: string, message: string) =>
  NextResponse.json({ error: { code, message } }, { status });

const getAllowedOrigins = () => {
  const origins = new Set<string>();

  for (const value of [
    process.env.APP_URL,
    ...(process.env.TRUSTED_ORIGINS ?? "").split(","),
  ]) {
    if (value === undefined || value.trim().length === 0) {
      continue;
    }

    try {
      origins.add(new URL(value.trim()).origin);
    } catch {
      continue;
    }
  }

  return origins;
};

const isAllowedOrigin = (request: Request) => {
  const origin = request.headers.get("origin");

  if (origin === null) {
    return false;
  }

  if (getAllowedOrigins().has(origin)) {
    return true;
  }

  return (
    process.env.NODE_ENV !== "production" &&
    origin === new URL(request.url).origin
  );
};

const detectFileType = (bytes: Buffer) => {
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return { mimeType: "image/jpeg", extension: "jpg" } satisfies AcceptedFile;
  }

  if (
    bytes.length >= 8 &&
    bytes.subarray(0, 8).equals(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    )
  ) {
    return { mimeType: "image/png", extension: "png" } satisfies AcceptedFile;
  }

  if (bytes.subarray(0, 5).toString("ascii") === "%PDF-") {
    return {
      mimeType: "application/pdf",
      extension: "pdf",
    } satisfies AcceptedFile;
  }

  return null;
};

const authorizeSupplier = async (request: Request) => {
  if (!isAllowedOrigin(request)) {
    return {
      response: errorResponse(
        403,
        "INVALID_ORIGIN",
        "Sumber permintaan tidak sah."
      ),
    };
  }

  const session = await auth.api.getSession({
    headers: request.headers,
  });

  if (session === null) {
    return {
      response: errorResponse(
        401,
        "UNAUTHENTICATED",
        "Silakan login terlebih dahulu."
      ),
    };
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, role: true },
  });

  if (user === null || user.role !== "pemasok") {
    return {
      response: errorResponse(
        403,
        "FORBIDDEN",
        "Hanya Pemasok yang dapat mengunggah berkas."
      ),
    };
  }

  return { userId: user.id };
};

const canUploadVerificationFile = async (userId: string) => {
  const supplierProfile = await prisma.supplierProfile.findUnique({
    where: { userId },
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

  return (
    supplierProfile?.verificationStatus !== "verified" &&
    latestSubmission?.status !== "pending"
  );
};

const getRateLimitResponse = async (request: Request, userId: string) => {
  const requestId = randomUUID();
  const rateLimitInputs = [
    {
      key: `verification-upload:user:${userId}`,
      limit: RATE_LIMIT_MAX_HITS,
      windowSeconds: RATE_LIMIT_WINDOW_SECONDS,
      requestId,
      actorId: userId,
    },
    {
      key: buildIpRateLimitKey("verification-upload", request.headers),
      limit: RATE_LIMIT_MAX_HITS,
      windowSeconds: RATE_LIMIT_WINDOW_SECONDS,
      requestId,
      actorId: userId,
    },
  ];

  const results = await Promise.all(
    rateLimitInputs.map(async (input) => await checkRateLimit(input))
  );
  const rateLimit = results.find((result) => !result.allowed);

  if (rateLimit === undefined) {
    return null;
  }

  return NextResponse.json(
    {
      error: {
        code: rateLimit.unavailable ? "RATE_LIMIT_UNAVAILABLE" : "RATE_LIMITED",
        message: rateLimit.unavailable
          ? "Layanan unggah sementara tidak tersedia."
          : "Batas unggah tercapai. Coba lagi dalam beberapa menit.",
      },
    },
    {
      status: rateLimit.unavailable ? 503 : 429,
      headers: { "Retry-After": String(rateLimit.retryAfterSeconds) },
    }
  );
};

const parseUpload = async (request: Request) => {
  let formData: FormData;

  try {
    formData = await request.formData();
  } catch {
    return {
      response: errorResponse(
        400,
        "VALIDATION_ERROR",
        "Form unggahan tidak valid."
      ),
    };
  }

  const file = formData.get("file");

  if (!(file instanceof File)) {
    return {
      response: errorResponse(
        400,
        "VALIDATION_ERROR",
        "Berkas wajib disertakan."
      ),
    };
  }

  if (file.size === 0 || file.size > MAX_FILE_SIZE_BYTES) {
    return {
      response: errorResponse(
        400,
        "VALIDATION_ERROR",
        "Ukuran berkas harus 1 byte sampai 4 MB."
      ),
    };
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  const detectedType = detectFileType(bytes);

  if (detectedType === null) {
    return {
      response: errorResponse(
        400,
        "VALIDATION_ERROR",
        "Isi berkas harus berupa JPG, PNG, atau PDF yang valid."
      ),
    };
  }

  return { bytes, detectedType };
};

const uploadToStorage = async (
  storageUrl: string,
  serviceKey: string,
  storageKey: string,
  bytes: Buffer,
  mimeType: string
) =>
  await fetch(
    `${storageUrl.replace(/\\/+$/u, "")}/storage/v1/object/private-verification/${storageKey}`,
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
  const response = await fetch(
    `${storageUrl.replace(/\\/+$/u, "")}/storage/v1/object/private-verification`,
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

  if (!response.ok) {
    throw new Error("Storage cleanup failed");
  }
};

const persistVerificationFile = async ({
  userId,
  storageUrl,
  serviceKey,
  bytes,
  detectedType,
}: {
  userId: string;
  storageUrl: string;
  serviceKey: string;
  bytes: Buffer;
  detectedType: AcceptedFile;
}) => {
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
    return errorResponse(
      503,
      "STORAGE_UNAVAILABLE",
      "Gagal menghubungi penyimpanan berkas."
    );
  }

  if (!storageResponse.ok) {
    logger.error(
      {
        component: "verification-upload",
        actorId: userId,
        storageStatus: storageResponse.status,
      },
      "Verification file storage upload failed"
    );

    return errorResponse(
      503,
      "STORAGE_UNAVAILABLE",
      "Berkas gagal disimpan."
    );
  }

  try {
    await prisma.verificationFile.create({
      data: {
        id: fileId,
        ownerUserId: userId,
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
        { component: "verification-upload", actorId: userId, fileId },
        "Orphaned verification object cleanup failed"
      );
    }

    logger.error(
      {
        component: "verification-upload",
        actorId: userId,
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

export const POST = async (request: Request) => {
  const authorization = await authorizeSupplier(request);

  if ("response" in authorization) {
    return authorization.response;
  }

  const { userId } = authorization;
  const canUpload = await canUploadVerificationFile(userId);

  if (!canUpload) {
    return errorResponse(
      409,
      "INVALID_STATE_TRANSITION",
      "Berkas tidak dapat diunggah pada status profil saat ini."
    );
  }

  const storageUrl = process.env.STORAGE_URL;
  const serviceKey = process.env.STORAGE_SERVICE_KEY;

  if (
    storageUrl === undefined ||
    storageUrl.length === 0 ||
    serviceKey === undefined ||
    serviceKey.length === 0
  ) {
    logger.error(
      { component: "verification-upload", actorId: userId },
      "Storage configuration is missing"
    );

    return errorResponse(
      503,
      "STORAGE_UNAVAILABLE",
      "Layanan unggah berkas belum dikonfigurasi."
    );
  }

  const rateLimitResponse = await getRateLimitResponse(request, userId);

  if (rateLimitResponse !== null) {
    return rateLimitResponse;
  }

  const upload = await parseUpload(request);

  if ("response" in upload) {
    return upload.response;
  }

  return await persistVerificationFile({
    userId,
    storageUrl,
    serviceKey,
    bytes: upload.bytes,
    detectedType: upload.detectedType,
  });
};
