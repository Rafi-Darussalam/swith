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

  const normalizedStorageKey = storageKey.replace(/^\/+/, "");

  if (baseUrl === null) {
    return `/local-storage/${PUBLIC_LISTINGS_BUCKET}/${normalizedStorageKey}`;
  }

  return `${baseUrl}/${normalizedStorageKey}`;
};
