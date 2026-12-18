import { auth } from "@/lib/auth";
import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";
import { buildIpRateLimitKey, checkRateLimit } from "@/lib/rate-limit";
import { getSupabaseStorageConfig } from "@/lib/storage/supabase-storage-config";

import { createVerificationUploadHandler } from "./handler";
import { createVerificationStorageAdapter } from "./storage";

const storageConfig = getSupabaseStorageConfig();

const storage = createVerificationStorageAdapter({
  storageUrl: storageConfig?.url,
  serviceKey: storageConfig?.serviceRoleKey,
});

const handlers = createVerificationUploadHandler({
  getSessionUserId: async (headers) => {
    const session = await auth.api.getSession({ headers });
    return session?.user.id ?? null;
  },
  findActor: async (userId) => {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, role: true },
    });

    return user;
  },
  findSupplierProfile: async (userId) => {
    const profile = await prisma.supplierProfile.findUnique({
      where: { userId },
      select: {
        verificationStatus: true,
        submissions: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { status: true },
        },
      },
    });

    return profile === null
      ? null
      : {
          verificationStatus: profile.verificationStatus,
          latestSubmissionStatus: profile.submissions[0]?.status ?? null,
        };
  },
  getAllowedOrigins: () => {
    const origins = new Set<string>();

    for (const value of [
      process.env.APP_URL,
      ...(process.env.TRUSTED_ORIGINS ?? "").split(","),
    ]) {
      if (value === undefined || value.trim().length === 0) continue;

      try {
        origins.add(new URL(value.trim()).origin);
      } catch {
        continue;
      }
    }

    return [...origins];
  },
  isProduction: process.env.NODE_ENV === "production",
  buildIpRateLimitKey,
  checkRateLimit,
  isStorageConfigured: storage.isConfigured,
  uploadFile: storage.uploadFile,
  removeFile: storage.removeFile,
  createMetadata: async (data) => {
    await prisma.verificationFile.create({ data });
  },
  logError: (payload, message) => logger.error(payload, message),
});

export const { POST } = handlers;
