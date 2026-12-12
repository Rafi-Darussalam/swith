import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

import { MAX_UPLOAD_BYTES, STORAGE_BUCKETS } from "@/lib/constants";
import { DomainError } from "@/lib/errors";
import { logWarn } from "@/lib/logger";

export type AllowedMimeType = "image/jpeg" | "image/png" | "application/pdf";

const MIME_TO_EXT: Record<AllowedMimeType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "application/pdf": "pdf",
};

const EXT_TO_ALLOWED_MIMES: Record<string, AllowedMimeType> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".pdf": "application/pdf",
};

export const detectMimeByMagicBytes = (
  bytes: Uint8Array
): AllowedMimeType | null => {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }

  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }

  if (
    bytes.length >= 5 &&
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  ) {
    return "application/pdf";
  }

  return null;
};

export interface ValidatedUpload {
  buffer: Buffer;
  mimeType: AllowedMimeType;
  extension: string;
  sizeBytes: number;
  sha256Hash: string;
}

export const validateUploadedFile = async (
  file: File,
  allowedMimes: readonly AllowedMimeType[]
): Promise<ValidatedUpload> => {
  if (file.size <= 0) {
    logWarn("security.upload_rejected", { reason: "empty_file" });
    throw new DomainError({
      code: "VALIDATION_ERROR",
      httpStatus: 400,
      safeMessage: "Berkas tidak boleh kosong.",
    });
  }

  if (file.size > MAX_UPLOAD_BYTES) {
    logWarn("security.upload_rejected", {
      reason: "exceeds_max_size",
      sizeBytes: file.size,
    });
    throw new DomainError({
      code: "VALIDATION_ERROR",
      httpStatus: 400,
      safeMessage: "Ukuran berkas melebihi batas maksimal 4 MB.",
    });
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const detectedMime = detectMimeByMagicBytes(buffer);

  if (!detectedMime || !allowedMimes.includes(detectedMime)) {
    logWarn("security.upload_rejected", {
      reason: "invalid_magic_bytes",
      detectedMime: detectedMime ?? "unknown",
    });
    throw new DomainError({
      code: "VALIDATION_ERROR",
      httpStatus: 400,
      safeMessage: "Format berkas tidak valid atau tidak didukung.",
    });
  }

  // SR-025 / SR-059: extension must match actual file magic bytes.
  const ext = path.extname(file.name).toLowerCase();
  if (ext !== "") {
    const extMime = EXT_TO_ALLOWED_MIMES[ext];
    if (extMime !== detectedMime) {
      logWarn("security.upload_rejected", {
        reason: "extension_mismatch",
        ext,
        detectedMime,
      });
      throw new DomainError({
        code: "VALIDATION_ERROR",
        httpStatus: 400,
        safeMessage: "Ekstensi berkas tidak sesuai dengan isi berkas.",
      });
    }
  }

  const sha256Hash = createHash("sha256").update(buffer).digest("hex");

  return {
    buffer,
    mimeType: detectedMime,
    extension: MIME_TO_EXT[detectedMime],
    sizeBytes: buffer.length,
    sha256Hash,
  };
};

const isSupabaseStorageEnabled = (): boolean => {
  const mode = process.env.STORAGE_ADAPTER;
  if (mode === "local-test") {
    return false;
  }
  return Boolean(process.env.STORAGE_URL && process.env.STORAGE_SERVICE_KEY);
};

const getLocalStorageRoot = (): string =>
  path.join(process.cwd(), ".local-storage");

const resolveSafeLocalPath = (bucket: string, storageKey: string): string => {
  const root = path.resolve(getLocalStorageRoot(), bucket);
  const fullPath = path.resolve(root, storageKey);
  if (!fullPath.startsWith(`${root}${path.sep}`)) {
    throw new DomainError({
      code: "VALIDATION_ERROR",
      httpStatus: 400,
      safeMessage: "Kunci berkas tidak valid.",
    });
  }
  return fullPath;
};

const getSupabaseStorageConfig = (): { baseUrl: string; serviceKey: string } => {
  const baseUrl = process.env.STORAGE_URL?.replace(/\/+$/, "");
  const serviceKey = process.env.STORAGE_SERVICE_KEY;
  if (!baseUrl || !serviceKey) {
    throw new DomainError({
      code: "INTERNAL_ERROR",
      httpStatus: 500,
      safeMessage: "Konfigurasi penyimpanan berkas belum lengkap.",
    });
  }
  return { baseUrl, serviceKey };
};

export const generateStorageKey = (
  prefix: string,
  extension: string
): { fileId: string; storageKey: string } => {
  const fileId = randomUUID();
  return {
    fileId,
    storageKey: `${prefix}/${fileId}.${extension}`,
  };
};

export const buildPublicListingPhotoUrl = (storageKey: string): string => {
  if (isSupabaseStorageEnabled()) {
    const baseUrl = process.env.STORAGE_URL?.replace(/\/+$/, "") ?? "";
    return `${baseUrl}/storage/v1/object/public/${STORAGE_BUCKETS.listingPhotos}/${storageKey}`;
  }
  return `/local-storage/${STORAGE_BUCKETS.listingPhotos}/${storageKey}`;
};

// shortcut: direct Supabase Storage REST calls via fetch instead of @supabase/supabase-js; upgrade if signed URLs or image transforms are needed.
export const uploadToStorage = async (
  bucket: string,
  storageKey: string,
  buffer: Buffer,
  mimeType: AllowedMimeType
): Promise<void> => {
  if (!isSupabaseStorageEnabled()) {
    const targetPath = resolveSafeLocalPath(bucket, storageKey);
    await mkdir(path.dirname(targetPath), { recursive: true });
    await writeFile(targetPath, buffer);
    return;
  }

  const { baseUrl, serviceKey } = getSupabaseStorageConfig();
  const response = await fetch(
    `${baseUrl}/storage/v1/object/${bucket}/${storageKey}`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${serviceKey}`,
        apikey: serviceKey,
        "Content-Type": mimeType,
        "x-upsert": "false",
      },
      body: new Uint8Array(buffer),
    }
  );

  if (!response.ok) {
    throw new Error(
      `Supabase storage upload failed (${response.status}): ${await response.text()}`
    );
  }
};

export const downloadFromStorage = async (
  bucket: string,
  storageKey: string
): Promise<Buffer> => {
  if (!isSupabaseStorageEnabled()) {
    const targetPath = resolveSafeLocalPath(bucket, storageKey);
    return await readFile(targetPath);
  }

  const { baseUrl, serviceKey } = getSupabaseStorageConfig();
  const response = await fetch(
    `${baseUrl}/storage/v1/object/${bucket}/${storageKey}`,
    {
      method: "GET",
      headers: {
        Authorization: `Bearer ${serviceKey}`,
        apikey: serviceKey,
      },
    }
  );

  if (!response.ok) {
    throw new Error(
      `Supabase storage download failed (${response.status}): ${await response.text()}`
    );
  }

  return Buffer.from(await response.arrayBuffer());
};

export const deleteFromStorage = async (
  bucket: string,
  storageKeys: readonly string[]
): Promise<void> => {
  if (storageKeys.length === 0) {
    return;
  }

  if (!isSupabaseStorageEnabled()) {
    for (const key of storageKeys) {
      const targetPath = resolveSafeLocalPath(bucket, key);
      await rm(targetPath, { force: true });
    }
    return;
  }

  const { baseUrl, serviceKey } = getSupabaseStorageConfig();
  const response = await fetch(`${baseUrl}/storage/v1/object/${bucket}`, {
    method: "DELETE",
    headers: {
      Authorization: `Bearer ${serviceKey}`,
      apikey: serviceKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ prefixes: [...storageKeys] }),
  });

  if (!response.ok) {
    throw new Error(
      `Supabase storage delete failed (${response.status}): ${await response.text()}`
    );
  }
};
