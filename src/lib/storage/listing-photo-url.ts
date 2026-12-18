import { getSupabaseProjectUrl } from "./supabase-storage-config";
import type { SupabaseStorageEnvironment } from "./supabase-storage-config";

interface ListingPhotoUrlEnvironment extends SupabaseStorageEnvironment {
  PUBLIC_STORAGE_BASE_URL?: string;
}

const readProcessEnvironment = (): ListingPhotoUrlEnvironment => ({
  SUPABASE_URL: process.env.SUPABASE_URL,
  SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
  STORAGE_URL: process.env.STORAGE_URL,
  STORAGE_SERVICE_KEY: process.env.STORAGE_SERVICE_KEY,
  PUBLIC_STORAGE_BASE_URL: process.env.PUBLIC_STORAGE_BASE_URL,
});

const PUBLIC_LISTINGS_BUCKET = "public-listings";

export const resolveListingPhotoUrl = (
  storageKey: string,
  environment: ListingPhotoUrlEnvironment = readProcessEnvironment(),
) => {
  // Older records may contain a complete public URL. Keep those URLs intact.
  if (/^https?:\/\//iu.test(storageKey)) {
    return storageKey;
  }

  const configuredBase = environment.PUBLIC_STORAGE_BASE_URL?.trim().replace(
    /\/+$/u,
    "",
  );
  const projectUrl = getSupabaseProjectUrl(environment);
  const baseUrl =
    configuredBase ||
    (projectUrl === null
      ? null
      : `${projectUrl}/storage/v1/object/public/${PUBLIC_LISTINGS_BUCKET}`);

  if (baseUrl === null) {
    throw new Error("Supabase Storage public URL is not configured");
  }

  const normalizedStorageKey = storageKey.replace(/^\/+/, "");

  return `${baseUrl}/${normalizedStorageKey}`;
};
