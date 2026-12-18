import { getSupabaseProjectUrl } from "./supabase-storage-config";
import type { SupabaseStorageEnvironment } from "./supabase-storage-config";

interface ListingPhotoUrlEnvironment extends SupabaseStorageEnvironment {
  PUBLIC_STORAGE_BASE_URL?: string;
}

const PUBLIC_LISTINGS_BUCKET = "public-listings";

export const resolveListingPhotoUrl = (
  storageKey: string,
  environment: ListingPhotoUrlEnvironment = process.env,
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
