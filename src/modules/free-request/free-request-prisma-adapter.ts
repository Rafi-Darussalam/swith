import type { Prisma } from "@/generated/prisma/client";

import { hashIdentifier, logSecurityEvent } from "@/lib/logger";
import { checkRateLimit } from "@/lib/rate-limit";
import { withLockedListingForFreeRequest } from "@/modules/listing";
import type { LockedFreeRequestListing } from "@/modules/listing";
import {
  findSupplierVerificationForFreeRequest,
  lockRequesterProfileForFreeRequest,
} from "@/modules/profile";
import { createFreeRequestIncomingNotification } from "@/modules/notification/notification-prisma-adapter";

import { createFreeRequestService } from "./free-request-service";
import type { FreeRequestCreationUnitOfWork } from "./free-request-service";

const createPrismaUnitOfWork = (
  tx: Prisma.TransactionClient,
  listing: LockedFreeRequestListing | null,
): FreeRequestCreationUnitOfWork => ({
  listing,
  loadRequesterProfile: async (userId) =>
    await lockRequesterProfileForFreeRequest(tx, userId),
  findSupplierVerification: async (supplierUserId) =>
    await findSupplierVerificationForFreeRequest(tx, supplierUserId),
  expirePendingRequests: async ({
    requesterUserId,
    listingId,
    cutoff,
    expiredAt,
  }) => {
    const staleRows = await tx.$queryRaw<{ id: string }[]>`
      SELECT "id"
      FROM "free_requests"
      WHERE
        "status" = 'pending'
        AND "created_at" <= ${cutoff}
        AND (
          "requester_user_id" = ${requesterUserId}
          OR "listing_id" = ${listingId}::uuid
        )
      ORDER BY "id"
      FOR UPDATE
    `;

    if (staleRows.length === 0) {
      return 0;
    }

    const staleIds = staleRows.map((row) => row.id);
    const updated = await tx.freeRequest.updateMany({
      where: {
        id: { in: staleIds },
        status: "pending",
      },
      data: {
        status: "expired",
        decidedAt: expiredAt,
        updatedAt: expiredAt,
      },
    });

    if (updated.count !== staleIds.length) {
      throw new Error("Expired free-request rows changed unexpectedly");
    }

    await tx.freeRequestStatusHistory.createMany({
      data: staleIds.map((freeRequestId) => ({
        freeRequestId,
        actorType: "system",
        actorUserId: null,
        fromStatus: "pending",
        toStatus: "expired",
        systemReason: "request_expired",
        createdAt: expiredAt,
      })),
    });

    return updated.count;
  },
  countPendingForRequester: async (requesterUserId) =>
    await tx.freeRequest.count({
      where: { requesterUserId, status: "pending" },
    }),
  countPendingForListing: async (listingId) =>
    await tx.freeRequest.count({
      where: { listingId, status: "pending" },
    }),
  countPendingForPair: async (requesterUserId, listingId) =>
    await tx.freeRequest.count({
      where: {
        requesterUserId,
        listingId,
        status: "pending",
      },
    }),
  findLatestRequesterCancellation: async (requesterUserId, listingId) => {
    const cancelled = await tx.freeRequest.findFirst({
      where: {
        requesterUserId,
        listingId,
        status: "cancelled",
        cancelledAt: { not: null },
      },
      orderBy: { cancelledAt: "desc" },
      select: { cancelledAt: true },
    });

    if (cancelled === null || cancelled.cancelledAt === null) {
      return null;
    }

    return { cancelledAt: cancelled.cancelledAt };
  },
  createPendingRequest: async ({
    listing: requestListing,
    requesterUserId,
    requesterProfile,
    quantity,
    note,
    createdAt,
    expiresAt,
  }) => {
    const created = await tx.freeRequest.create({
      data: {
        listingId: requestListing.id,
        supplierUserId: requestListing.supplierUserId,
        requesterUserId,
        quantity,
        note,
        listingTitleSnapshot: requestListing.title,
        listingUnitSnapshot: requestListing.unit,
        requesterNameSnapshot: requesterProfile.name,
        requesterTypeSnapshot: requesterProfile.requesterType,
        requesterRegencyNameSnapshot: requesterProfile.regencyName,
        requesterDistrictNameSnapshot: requesterProfile.districtName,
        requesterWhatsappSnapshot: requesterProfile.whatsappNumber,
        status: "pending",
        expiresAt,
        createdAt,
        updatedAt: createdAt,
      },
      select: {
        id: true,
        listingId: true,
        quantity: true,
        note: true,
        status: true,
        expiresAt: true,
        createdAt: true,
      },
    });

    await tx.freeRequestStatusHistory.create({
      data: {
        freeRequestId: created.id,
        actorType: "requester",
        actorUserId: requesterUserId,
        fromStatus: null,
        toStatus: "pending",
        createdAt,
      },
    });

    await createFreeRequestIncomingNotification(tx, {
      recipientUserId: requestListing.supplierUserId,
      listingId: requestListing.id,
      listingTitleSnapshot: requestListing.title,
      createdAt,
    });

    return {
      id: created.id,
      listingId: created.listingId,
      quantity: created.quantity,
      note: created.note,
      status: "pending",
      expiresAt: created.expiresAt.toISOString(),
      createdAt: created.createdAt.toISOString(),
    };
  },
});

const withPrismaCreationUnitOfWork = async <T>(
  listingId: string,
  operation: (unitOfWork: FreeRequestCreationUnitOfWork) => Promise<T>,
): Promise<T> =>
  await withLockedListingForFreeRequest(
    listingId,
    async ({ tx, listing }) =>
      await operation(createPrismaUnitOfWork(tx, listing)),
  );

export const freeRequestService = createFreeRequestService({
  withCreationUnitOfWork: withPrismaCreationUnitOfWork,
  checkRateLimit,
  hashActorId: hashIdentifier,
  logSecurityEvent,
  now: () => new Date(),
});
