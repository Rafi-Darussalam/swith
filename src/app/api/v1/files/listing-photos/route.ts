import { auth } from "@/lib/auth";
import { logSecurityEvent } from "@/lib/logger";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { resolveTrustedOrigins } from "@/lib/safe-action";
import { getSupabaseStorageConfig } from "@/lib/storage/supabase-storage-config";
import type { ListingPhotoMimeType } from "@/shared/schemas/listing";

import { createListingPhotoUploadHandler } from "./handler";

const PUBLIC_LISTINGS_BUCKET = "public-listings";

const saveListingPhoto = async ({
  storageKey,
  bytes,
  mimeType,
}: {
  storageKey: string;
  bytes: Uint8Array;
  mimeType: ListingPhotoMimeType;
}) => {
  const storageConfig = getSupabaseStorageConfig();

  if (storageConfig === null) {
    throw new Error("Supabase Storage is not configured");
  }

  {
    const uploadUrl = `${storageConfig.url}/storage/v1/object/${PUBLIC_LISTINGS_BUCKET}/${storageKey}`;

    const response = await fetch(uploadUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${storageConfig.serviceRoleKey}`,
        apikey: storageConfig.serviceRoleKey,
        "Content-Type": mimeType,
        "x-upsert": "false",
      },
      body: Buffer.from(bytes),
      cache: "no-store",
    });

    if (!response.ok) {
      throw new Error(`Supabase Storage upload failed (${response.status})`);
    }

    return;
  }

};

const handlers = createListingPhotoUploadHandler({
  getSessionUserId: async (headers) => {
    const session = await auth.api.getSession({ headers });

    return session?.user.id ?? null;
  },
  findActor: async (userId) => {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        role: true,
        supplierProfile: {
          select: {
            verificationStatus: true,
            activeSubmissionId: true,
          },
        },
      },
    });

    if (user === null) {
      return null;
    }

    return {
      role: user.role,
      verificationStatus: user.supplierProfile?.verificationStatus ?? null,
      hasActiveSubmission: user.supplierProfile?.activeSubmissionId !== null,
    };
  },
  getTrustedOrigins: resolveTrustedOrigins,
  checkRateLimit,
  saveFile: saveListingPhoto,
  logSecurityEvent,
});

export const { POST } = handlers;
