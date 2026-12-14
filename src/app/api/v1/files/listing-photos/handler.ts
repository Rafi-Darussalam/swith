import { randomUUID } from "node:crypto";

import { NextResponse } from "next/server";

import type { SecurityLogEntry } from "@/lib/logger";
import type { RateLimitCheckInput, RateLimitResult } from "@/lib/rate-limit";
import type {
  AppUserRole,
  SupplierVerificationStatus,
} from "@/shared/schemas/auth.schema";
import { LISTING_PHOTO_MAX_SIZE_BYTES } from "@/shared/schemas/listing";
import type { ListingPhotoMimeType } from "@/shared/schemas/listing";

const NO_STORE_CACHE_CONTROL = "no-store, private";
const HTTP_BAD_REQUEST = 400;
const HTTP_UNAUTHORIZED = 401;
const HTTP_FORBIDDEN = 403;
const HTTP_TOO_MANY_REQUESTS = 429;
const HTTP_SERVICE_UNAVAILABLE = 503;
const HTTP_CREATED = 201;
const HTTP_INTERNAL_SERVER_ERROR = 500;
const UPLOAD_RATE_LIMIT = 10;
const UPLOAD_RATE_WINDOW_SECONDS = 600;

const JPEG_MAGIC = [0xff, 0xd8, 0xff] as const;
const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const;

export const detectListingImageMimeType = (bytes: Uint8Array) => {
  const isJpeg =
    bytes.length >= JPEG_MAGIC.length &&
    JPEG_MAGIC.every((byte, index) => bytes[index] === byte);

  if (isJpeg) {
    return "image/jpeg" as const;
  }

  const isPng =
    bytes.length >= PNG_MAGIC.length &&
    PNG_MAGIC.every((byte, index) => bytes[index] === byte);

  if (isPng) {
    return "image/png" as const;
  }

  return null;
};

export interface ListingPhotoActorRecord {
  role: AppUserRole;
  verificationStatus: SupplierVerificationStatus | null;
  hasActiveSubmission: boolean;
}

export interface ListingPhotoUploadDependencies {
  getSessionUserId: (
    headers: Headers,
  ) => Promise<string | null> | string | null;
  findActor: (
    userId: string,
  ) => Promise<ListingPhotoActorRecord | null> | ListingPhotoActorRecord | null;
  getTrustedOrigins: () => string[];
  checkRateLimit: (
    input: RateLimitCheckInput,
  ) => Promise<RateLimitResult> | RateLimitResult;
  saveFile: (params: {
    storageKey: string;
    bytes: Uint8Array;
    mimeType: ListingPhotoMimeType;
  }) => Promise<string> | string;
  logSecurityEvent: (entry: SecurityLogEntry) => void;
}

const parseOrigin = (rawUrl: string | null) => {
  if (rawUrl === null) {
    return null;
  }

  const trimmed = rawUrl.trim();

  if (trimmed.length === 0) {
    return null;
  }

  try {
    return new URL(trimmed).origin;
  } catch {
    return null;
  }
};

const extractRequestOrigin = (headers: Headers) => {
  const originHeader = headers.get("origin");

  if (originHeader !== null && originHeader.trim().length > 0) {
    return parseOrigin(originHeader);
  }

  const hostHeader = headers.get("x-forwarded-host") ?? headers.get("host");

  if (hostHeader === null || hostHeader.trim().length === 0) {
    return null;
  }

  const protoHeader = headers.get("x-forwarded-proto") ?? "http";

  return parseOrigin(`${protoHeader}://${hostHeader.trim()}`);
};

const jsonError = (
  status: number,
  code: string,
  message: string,
  extraHeaders?: Record<string, string>,
) =>
  NextResponse.json(
    { error: { code, message } },
    {
      status,
      headers: {
        "Cache-Control": NO_STORE_CACHE_CONTROL,
        ...extraHeaders,
      },
    },
  );

export const createListingPhotoUploadHandler = (
  deps: ListingPhotoUploadDependencies,
) => {
  const POST = async (request: Request) => {
    const requestId = randomUUID();
    const requestOrigin = extractRequestOrigin(request.headers);
    const trustedOrigins = deps.getTrustedOrigins();

    if (requestOrigin === null || !trustedOrigins.includes(requestOrigin)) {
      deps.logSecurityEvent({
        component: "listing-photo-upload",
        actorId: "anonymous",
        event: "listing_photo.invalid_origin",
        outcome: "denied",
        requestId,
      });

      return jsonError(
        HTTP_FORBIDDEN,
        "INVALID_ORIGIN",
        "Permintaan tidak berasal dari sumber yang sah.",
      );
    }

    const userId = await deps.getSessionUserId(request.headers);

    if (userId === null) {
      return jsonError(
        HTTP_UNAUTHORIZED,
        "UNAUTHENTICATED",
        "Silakan login terlebih dahulu.",
      );
    }

    const actor = await deps.findActor(userId);

    if (actor === null) {
      return jsonError(
        HTTP_UNAUTHORIZED,
        "UNAUTHENTICATED",
        "Sesi tidak valid. Silakan login kembali.",
      );
    }

    if (actor.role !== "pemasok") {
      deps.logSecurityEvent({
        component: "listing-photo-upload",
        actorId: userId,
        event: "listing_photo.forbidden_role",
        outcome: "denied",
        requestId,
        details: { role: actor.role },
      });

      return jsonError(
        HTTP_FORBIDDEN,
        "FORBIDDEN",
        "Hanya akun Pemasok yang dapat mengunggah foto barang.",
      );
    }

    if (actor.verificationStatus !== "verified" || !actor.hasActiveSubmission) {
      deps.logSecurityEvent({
        component: "listing-photo-upload",
        actorId: userId,
        event: "listing_photo.supplier_unverified",
        outcome: "denied",
        requestId,
        details: {
          verificationStatus: actor.verificationStatus ?? "unsubmitted",
        },
      });

      return jsonError(
        HTTP_FORBIDDEN,
        "SUPPLIER_UNVERIFIED",
        "Hanya Pemasok terverifikasi yang dapat mengunggah foto barang.",
      );
    }

    const rateLimit = await deps.checkRateLimit({
      key: `listing-photo-upload:user:${userId}`,
      limit: UPLOAD_RATE_LIMIT,
      windowSeconds: UPLOAD_RATE_WINDOW_SECONDS,
      requestId,
      actorId: userId,
    });

    if (!rateLimit.allowed) {
      const status = rateLimit.unavailable
        ? HTTP_SERVICE_UNAVAILABLE
        : HTTP_TOO_MANY_REQUESTS;

      const message = rateLimit.unavailable
        ? "Layanan unggah sedang sibuk. Silakan coba beberapa saat lagi."
        : "Terlalu banyak unggahan foto. Silakan coba lagi nanti.";

      return jsonError(status, "RATE_LIMITED", message, {
        "Retry-After": String(rateLimit.retryAfterSeconds),
      });
    }

    let formData: FormData;

    try {
      formData = await request.formData();
    } catch {
      return jsonError(
        HTTP_BAD_REQUEST,
        "VALIDATION_ERROR",
        "Format permintaan unggah berkas tidak valid.",
      );
    }

    const uploaded = formData.get("file");

    if (!(uploaded instanceof File)) {
      return jsonError(
        HTTP_BAD_REQUEST,
        "VALIDATION_ERROR",
        "Berkas foto wajib dipilih.",
      );
    }

    if (uploaded.size <= 0) {
      return jsonError(
        HTTP_BAD_REQUEST,
        "VALIDATION_ERROR",
        "Berkas foto tidak boleh kosong.",
      );
    }

    if (uploaded.size > LISTING_PHOTO_MAX_SIZE_BYTES) {
      return jsonError(
        HTTP_BAD_REQUEST,
        "VALIDATION_ERROR",
        "Ukuran setiap foto maksimal 4 MB.",
      );
    }

    const bytes = new Uint8Array(await uploaded.arrayBuffer());
    const detectedMime = detectListingImageMimeType(bytes);

    if (detectedMime === null) {
      deps.logSecurityEvent({
        component: "listing-photo-upload",
        actorId: userId,
        event: "listing_photo.invalid_magic_bytes",
        outcome: "denied",
        requestId,
      });

      return jsonError(
        HTTP_BAD_REQUEST,
        "VALIDATION_ERROR",
        "Isi berkas foto harus berupa gambar JPG atau PNG yang valid.",
      );
    }

    const fileId = randomUUID();
    const extension = detectedMime === "image/jpeg" ? "jpg" : "png";
    const storageKey = `listings/${fileId}.${extension}`;

    let publicUrl: string;

    try {
      publicUrl = await deps.saveFile({
        storageKey,
        bytes,
        mimeType: detectedMime,
      });
    } catch {
      deps.logSecurityEvent({
        component: "listing-photo-upload",
        actorId: userId,
        event: "listing_photo.storage_failed",
        outcome: "error",
        requestId,
      });

      return jsonError(
        HTTP_SERVICE_UNAVAILABLE,
        "STORAGE_UNAVAILABLE",
        "Penyimpanan foto sementara tidak tersedia.",
      );
    }

    deps.logSecurityEvent({
      component: "listing-photo-upload",
      actorId: userId,
      event: "listing_photo.uploaded",
      outcome: "success",
      requestId,
      details: { fileId, mimeType: detectedMime, sizeBytes: bytes.byteLength },
    });

    return NextResponse.json(
      {
        data: {
          fileId,
          storageKey,
          publicUrl,
          mimeType: detectedMime,
          sizeBytes: bytes.byteLength,
        },
      },
      {
        status: HTTP_CREATED,
        headers: {
          "Cache-Control": NO_STORE_CACHE_CONTROL,
        },
      },
    );
  };

  return { POST };
};
