export interface SupabaseStorageEnvironment {
  SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  STORAGE_URL?: string;
  STORAGE_SERVICE_KEY?: string;
}

const readProcessEnvironment = (): SupabaseStorageEnvironment => ({
  SUPABASE_URL: process.env.SUPABASE_URL,
  SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
  STORAGE_URL: process.env.STORAGE_URL,
  STORAGE_SERVICE_KEY: process.env.STORAGE_SERVICE_KEY,
});

const firstNonEmpty = (...values: (string | undefined)[]) =>
  values
    .find((value) => value !== undefined && value.trim().length > 0)
    ?.trim() ?? null;

/** Supports canonical SUPABASE_* variables and legacy STORAGE_* aliases. */
export const getSupabaseProjectUrl = (
  environment: SupabaseStorageEnvironment = readProcessEnvironment(),
): string | null => {
  const candidate = firstNonEmpty(
    environment.SUPABASE_URL,
    environment.STORAGE_URL,
  );

  if (candidate === null) return null;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
};

export const getSupabaseServiceRoleKey = (
  environment: SupabaseStorageEnvironment = readProcessEnvironment(),
): string | null =>
  firstNonEmpty(
    environment.SUPABASE_SERVICE_ROLE_KEY,
    environment.STORAGE_SERVICE_KEY,
  );

export const getSupabaseStorageConfig = (
  environment: SupabaseStorageEnvironment = readProcessEnvironment(),
) => {
  const url = getSupabaseProjectUrl(environment);
  const serviceRoleKey = getSupabaseServiceRoleKey(environment);

  return url === null || serviceRoleKey === null
    ? null
    : { url, serviceRoleKey };
};
