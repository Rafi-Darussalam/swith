import { createHash, randomUUID } from "node:crypto";

import { NextResponse } from "next/server";

import type { RateLimitCheckInput, RateLimitResult } from "@/lib/rate-limit";

const MAX_FILE_SIZE_BYTES = 4 * 1024 * 1024;
const RATE_LIMIT_MAX_HITS = 10;
const RATE_LIMIT_WINDOW_SECONDS = 10 * 60;
const COMPONENT = "verification-upload";

interface AcceptedFile {
  mimeType: "image/jpeg" | "image/png" | "application/pdf";
  extension: "jpg" | "png" | "pdf";
}

export interface VerificationUploadActor {
  id: string;
  role: string;
}

export interface VerificationSupplierProfile {
  verificationStatus: string | null;
  latestSubmissionStatus: string | null;
}

export interface VerificationUploadDependencies {
  getSessionUserId: (headers: Headers) => Promise<string | null>;
  findActor: (userId: string) => Promise<VerificationUploadActor | null>;
  findSupplierProfile: (
    userId: string,
  ) => Promise<VerificationSupplierProfile | null>;
  getAllowedOrigins: () => string[];
  isProduction: boolean;
  buildIpRateLimitKey: (action: string, headers: Headers) => string;
  checkRateLimit: (input: RateLimitCheckInput) => Promise<RateLimitResult>;
  isStorageConfigured: () => boolean;
  uploadFile: (input: {
    storageKey: string;
    bytes: Uint8Array;
    mimeType: AcceptedFile["mimeType"];
  }) => Promise<void>;
  removeFile: (storageKey: string) => Promise<void>;
  createMetadata: (input: {
    id: string;
    ownerUserId: string;
    storageKey: string;
    mimeType: AcceptedFile["mimeType"];
    sizeBytes: number;
    sha256Hash: string;
  }) => Promise<void>;
  logError: (payload: Record<string, string | number>, message: string) => void;
}

const errorResponse = (
  status: number,
  code: string,
  message: string,
  headers?: HeadersInit,
) => NextResponse.json({ error: { code, message } }, { status, headers });

const detectFileType = (bytes: Uint8Array): AcceptedFile | null => {
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return { mimeType: "image/jpeg", extension: "jpg" };
  }

  const pngMagic = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (
    bytes.length >= pngMagic.length &&
    pngMagic.every((byte, index) => bytes[index] === byte)
  ) {
    return { mimeType: "image/png", extension: "png" };
  }

  if (Buffer.from(bytes.subarray(0, 5)).toString("ascii") === "%PDF-") {
    return { mimeType: "application/pdf", extension: "pdf" };
  }

  return null;
};

const isAllowedOrigin = (
  request: Request,
  allowedOrigins: string[],
  isProduction: boolean,
) => {
  const origin = request.headers.get("origin");
  if (origin === null) return false;
  if (allowedOrigins.includes(origin)) return true;
  return !isProduction && origin === new URL(request.url).origin;
};

export const createVerificationUploadHandler = (
  deps: VerificationUploadDependencies,
) => {
  const POST = async (request: Request) => {
    const requestId = randomUUID();

    if (
      !isAllowedOrigin(request, deps.getAllowedOrigins(), deps.isProduction)
    ) {
      return errorResponse(
        403,
        "INVALID_ORIGIN",
        "Sumber permintaan tidak sah.",
      );
    }

    const userId = await deps.getSessionUserId(request.headers);
    if (userId === null) {
      return errorResponse(
        401,
        "UNAUTHENTICATED",
        "Silakan login terlebih dahulu.",
      );
    }

    const actor = await deps.findActor(userId);
    if (actor === null || actor.role !== "pemasok") {
      return errorResponse(
        403,
        "FORBIDDEN",
        "Hanya Pemasok yang dapat mengunggah berkas.",
      );
    }

    const supplierProfile = await deps.findSupplierProfile(actor.id);
    if (
      supplierProfile?.verificationStatus === "verified" ||
      supplierProfile?.latestSubmissionStatus === "pending"
    ) {
      return errorResponse(
        409,
        "INVALID_STATE_TRANSITION",
        "Berkas tidak dapat diunggah pada status profil saat ini.",
      );
    }

    if (!deps.isStorageConfigured()) {
      deps.logError(
        { component: COMPONENT, actorId: actor.id },
        "Storage configuration is missing",
      );
      return errorResponse(
        503,
        "STORAGE_UNAVAILABLE",
        "Supabase Storage belum dikonfigurasi di server. Periksa SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY, lalu restart aplikasi.",
      );
    }

    const rateLimitInputs: RateLimitCheckInput[] = [
      {
        key: `verification-upload:user:${actor.id}`,
        limit: RATE_LIMIT_MAX_HITS,
        windowSeconds: RATE_LIMIT_WINDOW_SECONDS,
        requestId,
        actorId: actor.id,
      },
      {
        key: deps.buildIpRateLimitKey("verification-upload", request.headers),
        limit: RATE_LIMIT_MAX_HITS,
        windowSeconds: RATE_LIMIT_WINDOW_SECONDS,
        requestId,
        actorId: actor.id,
      },
    ];
    const rateLimitResults = await Promise.all(
      rateLimitInputs.map((input) => deps.checkRateLimit(input)),
    );
    const deniedRateLimit = rateLimitResults.find((result) => !result.allowed);

    if (deniedRateLimit !== undefined) {
      return NextResponse.json(
        {
          error: {
            code: deniedRateLimit.unavailable
              ? "RATE_LIMIT_UNAVAILABLE"
              : "RATE_LIMITED",
            message: deniedRateLimit.unavailable
              ? "Layanan unggah sementara tidak tersedia."
              : "Batas unggah tercapai. Coba lagi dalam beberapa menit.",
          },
        },
        {
          status: deniedRateLimit.unavailable ? 503 : 429,
          headers: { "Retry-After": String(deniedRateLimit.retryAfterSeconds) },
        },
      );
    }

    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      return errorResponse(
        400,
        "VALIDATION_ERROR",
        "Form unggahan tidak valid.",
      );
    }

    const file = formData.get("file");
    if (!(file instanceof File)) {
      return errorResponse(400, "VALIDATION_ERROR", "Berkas wajib disertakan.");
    }

    if (file.size === 0 || file.size > MAX_FILE_SIZE_BYTES) {
      return errorResponse(
        400,
        "VALIDATION_ERROR",
        "Ukuran berkas harus 1 byte sampai 4 MB.",
      );
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const detectedType = detectFileType(bytes);
    if (detectedType === null) {
      return errorResponse(
        400,
        "VALIDATION_ERROR",
        "Isi berkas harus berupa JPG, PNG, atau PDF yang valid.",
      );
    }

    const storageKey = `${randomUUID()}.${detectedType.extension}`;
    const fileId = randomUUID();
    const sha256Hash = createHash("sha256").update(bytes).digest("hex");

    try {
      await deps.uploadFile({
        storageKey,
        bytes,
        mimeType: detectedType.mimeType,
      });
    } catch (error) {
      const storageStatus =
        typeof error === "object" &&
        error !== null &&
        "status" in error &&
        typeof error.status === "number"
          ? error.status
          : undefined;

      if (storageStatus !== undefined) {
        deps.logError(
          { component: COMPONENT, actorId: actor.id, storageStatus },
          "Verification file storage upload failed",
        );
        return errorResponse(
          503,
          "STORAGE_UNAVAILABLE",
          "Berkas gagal disimpan.",
        );
      }

      return errorResponse(
        503,
        "STORAGE_UNAVAILABLE",
        "Gagal menghubungi penyimpanan berkas.",
      );
    }

    try {
      await deps.createMetadata({
        id: fileId,
        ownerUserId: actor.id,
        storageKey,
        mimeType: detectedType.mimeType,
        sizeBytes: bytes.byteLength,
        sha256Hash,
      });
    } catch (error) {
      try {
        await deps.removeFile(storageKey);
      } catch {
        deps.logError(
          { component: COMPONENT, actorId: actor.id, fileId },
          "Orphaned verification object cleanup failed",
        );
      }

      deps.logError(
        {
          component: COMPONENT,
          actorId: actor.id,
          errorName: error instanceof Error ? error.name : "UnknownError",
        },
        "Verification file metadata insert failed",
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
      { status: 201, headers: { "Cache-Control": "no-store, private" } },
    );
  };

  return { POST };
};
