import type { Prisma } from "@/generated/prisma/client";

import { hashIdentifier, logSecurityEvent } from "@/lib/logger";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  decrementFreeListingStockForRequest,
  restoreFreeListingStockForRequest,
  withLockedListingForFreeRequest,
} from "@/modules/listing";
import type { LockedFreeRequestListing } from "@/modules/listing";
import {
  findSupplierVerificationForFreeRequest,
  lockRequesterProfileForFreeRequest,
} from "@/modules/profile";
import {
  createFreeRequestIncomingNotification,
  createFreeRequestStatusNotification,
} from "@/modules/notification/notification-prisma-adapter";

import { createFreeRequestService } from "./free-request-service";
import type {
  FreeRequestApprovalUnitOfWork,
  FreeRequestCreationUnitOfWork,
  FreeRequestForApproval,
} from "./free-request-service";
import { transitionFreeRequests } from "./free-request-transition";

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
    const staleRows = await tx.$queryRaw<
      { id: string; listing_title_snapshot: string }[]
    >`
      SELECT "id", "listing_title_snapshot"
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
    const transitioned = await transitionFreeRequests(tx, {
      where: { id: { in: staleIds } },
      fromStatus: "pending",
      toStatus: "expired",
      data: {
        decidedAt: expiredAt,
        updatedAt: expiredAt,
      },
    });

    if (transitioned.length !== staleIds.length) {
      throw new Error("Expired free-request rows changed unexpectedly");
    }

    await tx.freeRequestStatusHistory.createMany({
      data: transitioned.map((request) => ({
        freeRequestId: request.id,
        actorType: "system",
        actorUserId: null,
        fromStatus: "pending",
        toStatus: "expired",
        systemReason: "request_expired",
        createdAt: expiredAt,
      })),
    });

    const listingTitlesByRequestId = new Map(
      staleRows.map((request) => [request.id, request.listing_title_snapshot]),
    );
    for (const request of transitioned) {
      const listingTitleSnapshot = listingTitlesByRequestId.get(request.id);
      if (listingTitleSnapshot === undefined) {
        throw new Error("Expired free-request snapshot was not found");
      }

      await createFreeRequestStatusNotification(tx, {
        freeRequestId: request.id,
        recipientUserId: request.requesterUserId,
        listingTitleSnapshot,
        status: "expired",
        createdAt: expiredAt,
      });
    }

    return transitioned.length;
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

const loadPrisma = async () => {
  const { prisma } = await import("@/lib/prisma");
  return prisma;
};

const withPrismaApprovalUnitOfWork = async <T>(
  freeRequestId: string,
  operation: (unitOfWork: FreeRequestApprovalUnitOfWork) => Promise<T>,
): Promise<T> => {
  const prisma = await loadPrisma();

  // This read discovers the immutable listing association without taking a
  // request-row lock. The transaction then acquires locks in canonical order:
  // listing first, free_request second.
  const association = await prisma.freeRequest.findUnique({
    where: { id: freeRequestId },
    select: { listingId: true },
  });

  if (association === null) {
    return await operation({
      listing: null,
      freeRequest: null,
      decrementListingStock: async () => false,
      approvePendingRequest: async () => false,
      rejectPendingRequest: async () => false,
      cancelApprovedRequest: async () => false,
      restoreListingStock: async () => false,
      expirePendingRequest: async () => false,
      cancelPendingRequest: async () => false,
      createStatusHistory: async () => undefined,
    });
  }

  return await withLockedListingForFreeRequest(
    association.listingId,
    async ({ tx, listing }) => {
      const rows = await tx.$queryRaw<
        {
          id: string;
          listing_id: string;
          supplier_user_id: string;
          requester_user_id: string;
          listing_title_snapshot: string;
          quantity: number;
          status: FreeRequestForApproval["status"];
          expires_at: Date;
        }[]
      >`
        SELECT
          "id",
          "listing_id",
          "supplier_user_id",
          "requester_user_id",
          "listing_title_snapshot",
          "quantity",
          "status",
          "expires_at"
        FROM "free_requests"
        WHERE "id" = ${freeRequestId}::uuid
        FOR UPDATE
      `;

      const row = rows.at(0);
      const freeRequest =
        row === undefined
          ? null
          : {
              id: row.id,
              listingId: row.listing_id,
              supplierUserId: row.supplier_user_id,
              requesterUserId: row.requester_user_id,
              quantity: row.quantity,
              status: row.status,
              expiresAt: row.expires_at,
            };

      const unitOfWork: FreeRequestApprovalUnitOfWork = {
        listing,
        freeRequest,
        decrementListingStock: async (params) =>
          await decrementFreeListingStockForRequest(tx, {
            listingId: association.listingId,
            ...params,
          }),
        approvePendingRequest: async (decidedAt) => {
          const transitioned = await transitionFreeRequests(tx, {
            where: { id: freeRequestId, expiresAt: { gt: decidedAt } },
            fromStatus: "pending",
            toStatus: "approved",
            data: { decidedAt, updatedAt: decidedAt },
          });

          if (transitioned.length !== 1) {
            return false;
          }
          if (row === undefined) {
            throw new Error("Approved free-request snapshot was not found");
          }

          await createFreeRequestStatusNotification(tx, {
            freeRequestId,
            recipientUserId: row.requester_user_id,
            listingTitleSnapshot: row.listing_title_snapshot,
            status: "approved",
            createdAt: decidedAt,
          });
          return true;
        },
        rejectPendingRequest: async (rejectionReason, decidedAt) => {
          const transitioned = await transitionFreeRequests(tx, {
            where: { id: freeRequestId, expiresAt: { gt: decidedAt } },
            fromStatus: "pending",
            toStatus: "rejected",
            data: { rejectionReason, decidedAt, updatedAt: decidedAt },
          });

          if (transitioned.length !== 1) {
            return false;
          }
          if (row === undefined) {
            throw new Error("Rejected free-request snapshot was not found");
          }

          await createFreeRequestStatusNotification(tx, {
            freeRequestId,
            recipientUserId: row.requester_user_id,
            listingTitleSnapshot: row.listing_title_snapshot,
            status: "rejected",
            createdAt: decidedAt,
          });
          return true;
        },
        cancelApprovedRequest: async (cancelledAt) => {
          const transitioned = await transitionFreeRequests(tx, {
            where: { id: freeRequestId },
            fromStatus: "approved",
            toStatus: "cancelled_by_supplier",
            data: { cancelledAt, updatedAt: cancelledAt },
          });

          if (transitioned.length !== 1) {
            return false;
          }
          if (row === undefined) {
            throw new Error("Cancelled free-request snapshot was not found");
          }

          await createFreeRequestStatusNotification(tx, {
            freeRequestId,
            recipientUserId: row.requester_user_id,
            listingTitleSnapshot: row.listing_title_snapshot,
            status: "cancelled_by_supplier",
            createdAt: cancelledAt,
          });
          return true;
        },
        restoreListingStock: async (params) => {
          if (listing === null) {
            return false;
          }

          return await restoreFreeListingStockForRequest(tx, {
            listingId: association.listingId,
            ...params,
          });
        },
        expirePendingRequest: async (expiredAt) => {
          const transitioned = await transitionFreeRequests(tx, {
            where: { id: freeRequestId, expiresAt: { lte: expiredAt } },
            fromStatus: "pending",
            toStatus: "expired",
            data: { decidedAt: expiredAt, updatedAt: expiredAt },
          });

          if (transitioned.length !== 1) {
            return false;
          }
          if (row === undefined) {
            throw new Error("Expired free-request snapshot was not found");
          }

          await createFreeRequestStatusNotification(tx, {
            freeRequestId,
            recipientUserId: row.requester_user_id,
            listingTitleSnapshot: row.listing_title_snapshot,
            status: "expired",
            createdAt: expiredAt,
          });
          return true;
        },
        cancelPendingRequest: async (cancelledAt) => {
          const transitioned = await transitionFreeRequests(tx, {
            where: { id: freeRequestId, expiresAt: { gt: cancelledAt } },
            fromStatus: "pending",
            toStatus: "cancelled",
            data: { cancelledAt, updatedAt: cancelledAt },
          });

          return transitioned.length === 1;
        },
        createStatusHistory: async (params) => {
          await tx.freeRequestStatusHistory.create({
            data: {
              freeRequestId,
              actorType: params.actorType,
              actorUserId: params.actorUserId,
              fromStatus: params.fromStatus ?? "pending",
              toStatus: params.toStatus,
              systemReason: params.systemReason ?? null,
              createdAt: params.createdAt,
            },
          });
        },
      };

      return await operation(unitOfWork);
    },
  );
};


/**
 * Reconciles expired pending requests for one requester before their read
 * model is returned. Each listing is locked before its request rows, matching
 * the lock order used by approval and listing closure (listing -> free_request).
 * History and expiry notifications are written only for successful transitions.
 */
export const reconcileRequesterFreeRequestExpiry = async (
  requesterUserId: string,
  serverNow: Date,
): Promise<void> => {
  const prisma = await loadPrisma();
  const candidateRows = await prisma.freeRequest.findMany({
    where: {
      requesterUserId,
      status: "pending",
      expiresAt: { lte: serverNow },
    },
    distinct: ["listingId"],
    orderBy: { listingId: "asc" },
    select: { listingId: true },
  });

  // Process listing locks in a deterministic order. No request row is locked
  // before its parent listing, preserving US502/US204 lock ordering.
  for (const { listingId } of candidateRows) {
    await withLockedListingForFreeRequest(listingId, async ({ tx }) => {
      const staleRows = await tx.$queryRaw<
        { id: string; listing_title_snapshot: string }[]
      >`
        SELECT "id", "listing_title_snapshot"
        FROM "free_requests"
        WHERE
          "requester_user_id" = ${requesterUserId}
          AND "listing_id" = ${listingId}::uuid
          AND "status" = 'pending'
          AND "expires_at" <= ${serverNow}
        ORDER BY "id"
        FOR UPDATE
      `;

      if (staleRows.length === 0) {
        return;
      }

      const transitioned = await transitionFreeRequests(tx, {
        where: {
          id: { in: staleRows.map((row) => row.id) },
          requesterUserId,
          listingId,
          expiresAt: { lte: serverNow },
        },
        fromStatus: "pending",
        toStatus: "expired",
        data: { decidedAt: serverNow, updatedAt: serverNow },
      });

      if (transitioned.length === 0) {
        return;
      }

      await tx.freeRequestStatusHistory.createMany({
        data: transitioned.map((request) => ({
          freeRequestId: request.id,
          actorType: "system",
          actorUserId: null,
          fromStatus: "pending",
          toStatus: "expired",
          systemReason: "request_expired",
          createdAt: serverNow,
        })),
      });

      const titlesByRequestId = new Map(
        staleRows.map((row) => [row.id, row.listing_title_snapshot]),
      );
      for (const request of transitioned) {
        const listingTitleSnapshot = titlesByRequestId.get(request.id);
        if (listingTitleSnapshot === undefined) {
          throw new Error("Expired free-request snapshot was not found");
        }

        await createFreeRequestStatusNotification(tx, {
          freeRequestId: request.id,
          recipientUserId: request.requesterUserId,
          listingTitleSnapshot,
          status: "expired",
          createdAt: serverNow,
        });
      }
    });
  }
};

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
  withApprovalUnitOfWork: withPrismaApprovalUnitOfWork,
  checkRateLimit,
  hashActorId: hashIdentifier,
  logSecurityEvent,
  now: () => new Date(),
});
