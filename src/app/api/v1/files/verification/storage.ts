import { getSupabaseStorageConfig } from "@/lib/storage/supabase-storage-config";

const PRIVATE_VERIFICATION_BUCKET = "private-verification";

export class VerificationStorageError extends Error {
  constructor(public readonly status: number) {
    super("Verification storage request failed");
    this.name = "VerificationStorageError";
  }
}

type VerificationStorageConfig = NonNullable<
  ReturnType<typeof getSupabaseStorageConfig>
>;

export const createVerificationStorageAdapter = ({
  storageUrl,
  serviceKey,
  getStorageConfig = () =>
    getSupabaseStorageConfig({
      STORAGE_URL: storageUrl,
      STORAGE_SERVICE_KEY: serviceKey,
    }),
}: {
  storageUrl?: string;
  serviceKey?: string;
  getStorageConfig?: () => VerificationStorageConfig | null;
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

  const isConfigured = () => getStorageConfig() !== null;

  const uploadFile = async ({
    storageKey,
    bytes,
    mimeType,
  }: {
    storageKey: string;
    bytes: Uint8Array;
    mimeType: "image/jpeg" | "image/png" | "application/pdf";
  }) => {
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

  const removeFile = async (storageKey: string) => {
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

  return { isConfigured, uploadFile, removeFile };
};
