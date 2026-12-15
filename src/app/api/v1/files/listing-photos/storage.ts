import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import type { ListingPhotoMimeType } from "@/shared/schemas/listing";

const BUCKET = "public-listings";
const STORAGE_KEY_PATTERN =
  /^listings\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:jpg|png)$/iu;

export interface ListingPhotoStorageEnvironment {
  NODE_ENV?: string;
  SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
}

interface ListingPhotoStorageDependencies {
  env?: ListingPhotoStorageEnvironment;
  fetcher?: typeof fetch;
  writeLocalFile?: (storageKey: string, bytes: Uint8Array) => Promise<void>;
}

const writeToLocalFilesystem = async (
  storageKey: string,
  bytes: Uint8Array,
) => {
  const root = path.resolve(process.cwd(), ".local-storage", BUCKET);
  const target = path.resolve(root, storageKey);

  if (!target.startsWith(`${root}${path.sep}`)) {
    throw new Error("Invalid listing photo storage key");
  }

  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, bytes, { flag: "wx" });
};

export const createListingPhotoStorage = ({
  env = process.env,
  fetcher = fetch,
  writeLocalFile = writeToLocalFilesystem,
}: ListingPhotoStorageDependencies = {}) => {
  return async ({
    storageKey,
    bytes,
    mimeType,
  }: {
    storageKey: string;
    bytes: Uint8Array;
    mimeType: ListingPhotoMimeType;
  }) => {
    if (!STORAGE_KEY_PATTERN.test(storageKey)) {
      throw new Error("Invalid listing photo storage key");
    }

    const supabaseUrl = env.SUPABASE_URL?.trim() ?? "";
    const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? "";

    if (supabaseUrl.length === 0 && serviceRoleKey.length === 0) {
      if (env.NODE_ENV !== "development") {
        throw new Error("Supabase Storage configuration is required");
      }

      await writeLocalFile(storageKey, bytes);
      return `/local-storage/${BUCKET}/${storageKey}`;
    }

    if (supabaseUrl.length === 0 || serviceRoleKey.length === 0) {
      throw new Error("Supabase Storage configuration is incomplete");
    }

    let baseUrl: string;

    try {
      const parsedUrl = new URL(supabaseUrl);
      if (parsedUrl.protocol !== "https:" && parsedUrl.protocol !== "http:") {
        throw new Error("Unsupported protocol");
      }
      baseUrl = parsedUrl.origin;
    } catch {
      throw new Error("Supabase Storage URL is invalid");
    }

    const encodedKey = storageKey
      .split("/")
      .map((segment) => encodeURIComponent(segment))
      .join("/");
    const response = await fetcher(
      `${baseUrl}/storage/v1/object/${BUCKET}/${encodedKey}`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${serviceRoleKey}`,
          "Content-Type": mimeType,
          "x-upsert": "false",
        },
        body: Buffer.from(bytes),
      },
    );

    if (!response.ok) {
      throw new Error(`Supabase Storage upload failed (${response.status})`);
    }

    return `${baseUrl}/storage/v1/object/public/${BUCKET}/${encodedKey}`;
  };
};
