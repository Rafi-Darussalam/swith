import { auth } from "@/lib/auth";
import { logSecurityEvent } from "@/lib/logger";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { resolveTrustedOrigins } from "@/lib/safe-action";

import { createListingPhotoStorage } from "./storage";
import { createListingPhotoUploadHandler } from "./handler";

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
  saveFile: createListingPhotoStorage(),
  logSecurityEvent,
});

export const { POST } = handlers;
