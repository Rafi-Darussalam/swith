import { prisma } from "@/lib/prisma";
import { logSecurityEvent } from "@/lib/logger";

import { createFreeRequestContactService } from "./free-request-contact-service";
import type {
  FindApprovedFreeRequestContactParams,
} from "./free-request-contact-service";

const findApprovedContact = async ({
  freeRequestId,
  actorUserId,
  role,
}: FindApprovedFreeRequestContactParams) => {
  if (role === "peminta") {
    const request = await prisma.freeRequest.findFirst({
      where: {
        id: freeRequestId,
        requesterUserId: actorUserId,
        status: "approved",
      },
      select: {
        supplier: {
          select: {
            supplierProfile: {
              select: {
                activeSubmission: {
                  select: {
                    businessName: true,
                    whatsappNumber: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    if (request === null) {
      return null;
    }

    const activeSubmission =
      request.supplier.supplierProfile?.activeSubmission;

    if (activeSubmission === null || activeSubmission === undefined) {
      throw new Error(
        "Approved free request supplier has no active submission",
      );
    }

    return {
      counterpartyName: activeSubmission.businessName,
      whatsappNumber: activeSubmission.whatsappNumber,
    };
  }

  const request = await prisma.freeRequest.findFirst({
    where: {
      id: freeRequestId,
      supplierUserId: actorUserId,
      status: "approved",
    },
    select: {
      requesterNameSnapshot: true,
      requesterWhatsappSnapshot: true,
    },
  });

  if (request === null) {
    return null;
  }

  return {
    counterpartyName: request.requesterNameSnapshot,
    whatsappNumber: request.requesterWhatsappSnapshot,
  };
};

export const freeRequestContactService = createFreeRequestContactService({
  findContactAuthorization: async (freeRequestId) =>
    await prisma.freeRequest.findUnique({
      where: { id: freeRequestId },
      select: {
        requesterUserId: true,
        supplierUserId: true,
        status: true,
      },
    }),
  findApprovedContact,
  logSecurityEvent,
});
