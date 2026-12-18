import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

import { getSupabaseStorageConfig } from "@/lib/storage/supabase-storage-config";

const PRIVATE_VERIFICATION_BUCKET = "private-verification";

const LOCAL_VERIFICATION_STORAGE_ROOT = path.resolve(
  process.cwd(),
  ".local-storage",
  PRIVATE_VERIFICATION_BUCKET,
);

export class VerificationStorageError extends Error {
  constructor(public readonly status: number) {
    super("Verification storage request failed");
    this.name = "VerificationStorageError";
  }
}

type VerificationStorageConfig = NonNullable<
  ReturnType<typeof getSupabaseStorageConfig>
>;

const resolveLocalPath = (storageKey: string) => {
  const normalizedKey = storageKey.replace(/^\/+/u, "");
  const resolved = path.resolve(LOCAL_VERIFICATION_STORAGE_ROOT, normalizedKey);
  const relative = path.relative(LOCAL_VERIFICATION_STORAGE_ROOT, resolved);

  if (
    relative.length === 0 ||
    relative.startsWith("..") ||
    path.isAbsolute(relative)
  ) {
    throw new VerificationStorageError(400);
  }

  return resolved;
};

export const createVerificationStorageAdapter = ({
  storageUrl,
  serviceKey,
  getStorageConfig = () =>
    getSupabaseStorageConfig({
      STORAGE_URL: storageUrl,
      STORAGE_SERVICE_KEY: serviceKey,
    }),
  allowLocalFallback = false,
}: {
  storageUrl?: string;
  serviceKey?: string;
  getStorageConfig?: () => VerificationStorageConfig | null;
  allowLocalFallback?: boolean;
}) => {
  const getCredentials = () => {
    const configured = getStorageConfig();

    if (configured === null) {
      throw new Error("Verification storage is not configured");
    }

    return {
      baseUrl: configured.url,
      key: configured.serviceRoleKey,
    };
  };

  const hasRemoteStorage = () => getStorageConfig() !== null;

  const isConfigured = () => hasRemoteStorage() || allowLocalFallback;

  const uploadFile = async ({
    storageKey,
    bytes,
    mimeType,
  }: {
    storageKey: string;
    bytes: Uint8Array;
    mimeType: "image/jpeg" | "image/png" | "application/pdf";
  }) => {
    if (!hasRemoteStorage()) {
      if (!allowLocalFallback) {
        throw new Error("Verification storage is not configured");
      }

      const targetPath = resolveLocalPath(storageKey);

      await mkdir(path.dirname(targetPath), { recursive: true });
      await writeFile(targetPath, bytes);

      return;
    }

    const { baseUrl, key } = getCredentials();
    const response = await fetch(
      `${baseUrl}/storage/v1/object/${PRIVATE_VERIFICATION_BUCKET}/${storageKey}`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          apikey: key,
          "Content-Type": mimeType,
          "x-upsert": "false",
        },
        body: Uint8Array.from(bytes).buffer,
        cache: "no-store",
      },
    );

    if (!response.ok) {
      throw new VerificationStorageError(response.status);
    }
  };

  const downloadFile = async (storageKey: string): Promise<Uint8Array> => {
    if (!hasRemoteStorage()) {
      if (!allowLocalFallback) {
        throw new Error("Verification storage is not configured");
      }

      const targetPath = resolveLocalPath(storageKey);

      try {
        const buffer = await readFile(targetPath);

        return new Uint8Array(buffer);
      } catch (error) {
        if (
          error instanceof Error &&
          "code" in error &&
          error.code === "ENOENT"
        ) {
          throw new VerificationStorageError(404);
        }

        throw new VerificationStorageError(503);
      }
    }

    const { baseUrl, key } = getCredentials();
    const encodedKey = storageKey
      .split("/")
      .map((segment) => encodeURIComponent(segment))
      .join("/");

    const response = await fetch(
      `${baseUrl}/storage/v1/object/authenticated/${PRIVATE_VERIFICATION_BUCKET}/${encodedKey}`,
      {
        headers: {
          Authorization: `Bearer ${key}`,
          apikey: key,
        },
        cache: "no-store",
      },
    );

    if (!response.ok) {
      throw new VerificationStorageError(response.status);
    }

    return new Uint8Array(await response.arrayBuffer());
  };

  const removeFile = async (storageKey: string) => {
    if (!hasRemoteStorage()) {
      if (!allowLocalFallback) {
        throw new Error("Verification storage is not configured");
      }

      const targetPath = resolveLocalPath(storageKey);

      try {
        await unlink(targetPath);
      } catch (error) {
        if (
          error instanceof Error &&
          "code" in error &&
          error.code === "ENOENT"
        ) {
          return;
        }

        throw new VerificationStorageError(503);
      }

      return;
    }

    const { baseUrl, key } = getCredentials();
    const response = await fetch(
      `${baseUrl}/storage/v1/object/${PRIVATE_VERIFICATION_BUCKET}`,
      {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${key}`,
          apikey: key,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ prefixes: [storageKey] }),
        cache: "no-store",
      },
    );

    if (!response.ok) {
      throw new VerificationStorageError(response.status);
    }
  };

  return { isConfigured, uploadFile, downloadFile, removeFile };
};
