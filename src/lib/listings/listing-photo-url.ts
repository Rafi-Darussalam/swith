const BUCKET = "public-listings";
const STORAGE_KEY_PATTERN =
  /^listings\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:jpg|png)$/iu;

export const buildListingPhotoUrl = (
  storageKey: string,
  env: NodeJS.ProcessEnv = process.env,
): string | null => {
  if (!STORAGE_KEY_PATTERN.test(storageKey)) {
    return null;
  }

  const supabaseUrl = env.SUPABASE_URL?.trim().replace(/\/+$/u, "");
  if (supabaseUrl) {
    return `${supabaseUrl}/storage/v1/object/public/${BUCKET}/${storageKey}`;
  }

  const publicBaseUrl = env.PUBLIC_STORAGE_BASE_URL?.trim().replace(/\/+$/u, "");
    /\\/+$/u,
    "",
  );
  if (publicBaseUrl) {
    return `${publicBaseUrl}/${storageKey}`;
  }

  if (env.NODE_ENV === "development") {
    return `/local-storage/${BUCKET}/${storageKey}`;
  }

  return null;
};
