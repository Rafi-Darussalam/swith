import { DomainError } from "@/lib/errors";

import type { FreeRequestActor } from "./free-request-service";

const HTTP_UNAUTHORIZED = 401;
const HTTP_FORBIDDEN = 403;
const REQUEST_EXPIRY_DAYS = 14;
const SECONDS_PER_DAY = 24 * 60 * 60;
const MS_PER_SECOND = 1000;

export type RequesterFreeRequestStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "expired"
  | "cancelled"
  | "cancelled_by_supplier";

export interface RequesterFreeRequestItem {
  id: string;
  listingId: string;
  listingTitle: string;
  listingUnit: string;
  quantity: number;
  note?: string;
  thumbnailUrl?: string;
  supplierName: string;
  supplierLocation: string;
  supplierVerified: boolean;
  supplierWhatsapp?: string;
  status: RequesterFreeRequestStatus;
  rejectionReason?: string;
  createdAt: string;
  expiresAt: string;
  decidedAt?: string;
  cancelledAt?: string;
}

export interface RawRequesterFreeRequestRow {
  id: string;
  listingId: string;
  listingTitleSnapshot: string;
  listingUnitSnapshot: string;
  quantity: number;
  note: string | null;
  status: RequesterFreeRequestStatus;
  rejectionReason: string | null;
  createdAt: Date;
  expiresAt: Date;
  decidedAt: Date | null;
  cancelledAt: Date | null;
  thumbnailStorageKey: string | null;
  supplierName: string;
  supplierLocation: string;
  supplierVerified: boolean;
  supplierWhatsapp: string | null;
}

export interface FreeRequestQueriesDependencies {
  expirePendingForRequester: (params: {
    requesterUserId: string;
    cutoff: Date;
    expiredAt: Date;
  }) => Promise<number>;
  findRequestsForRequester: (
    requesterUserId: string,
  ) => Promise<RawRequesterFreeRequestRow[]>;
  buildThumbnailUrl: (storageKey: string | null) => string | undefined;
  now: () => Date;
}

const buildPublicThumbnailUrl = (
  storageKey: string | null,
): string | undefined => {
  if (storageKey === null || storageKey === "") {
    return undefined;
  }

  const baseUrl = process.env.PUBLIC_STORAGE_BASE_URL ?? "";

  if (baseUrl === "") {
    return undefined;
  }

  return `${baseUrl.replace(/\/$/u, "")}/${storageKey.replace(/^\//u, "")}`;
};

const loadPrisma = async () => {
  const { prisma } = await import("@/lib/prisma");

  return prisma;
};

export const createFreeRequestQueries = (
  deps: FreeRequestQueriesDependencies,
) => {
  const listRequesterFreeRequests = async (
    actor: FreeRequestActor,
  ): Promise<RequesterFreeRequestItem[]> => {
    if (actor.userId.trim().length === 0) {
      throw new DomainError({
        code: "UNAUTHENTICATED",
        httpStatus: HTTP_UNAUTHORIZED,
        safeMessage: "Silakan login terlebih dahulu.",
      });
    }

    if (actor.role !== "peminta") {
      throw new DomainError({
        code: "FORBIDDEN",
        httpStatus: HTTP_FORBIDDEN,
        safeMessage:
          "Hanya akun Peminta yang dapat melihat daftar permintaan barang gratis.",
      });
    }

    const now = deps.now();
    const cutoff = new Date(
      now.getTime() - REQUEST_EXPIRY_DAYS * SECONDS_PER_DAY * MS_PER_SECOND,
    );

    await deps.expirePendingForRequester({
      requesterUserId: actor.userId,
      cutoff,
      expiredAt: now,
    });

    const rows = await deps.findRequestsForRequester(actor.userId);

    return rows.map((row): RequesterFreeRequestItem => {
      const thumbnailUrl = deps.buildThumbnailUrl(row.thumbnailStorageKey);
      // SR-051: supplier WhatsApp contact is exposed ONLY while status is approved.
      const supplierWhatsapp =
        row.status === "approved" &&
        row.supplierWhatsapp !== null &&
        row.supplierWhatsapp.trim().length > 0
          ? row.supplierWhatsapp
          : undefined;

      return {
        id: row.id,
        listingId: row.listingId,
        listingTitle: row.listingTitleSnapshot,
        listingUnit: row.listingUnitSnapshot,
        quantity: row.quantity,
        note: row.note ?? undefined,
        thumbnailUrl,
        supplierName: row.supplierName,
        supplierLocation: row.supplierLocation,
        supplierVerified: row.supplierVerified,
        supplierWhatsapp,
        status: row.status,
        rejectionReason: row.rejectionReason ?? undefined,
        createdAt: row.createdAt.toISOString(),
        expiresAt: row.expiresAt.toISOString(),
        decidedAt:
          row.decidedAt !== null && row.status !== "expired"
            ? row.decidedAt.toISOString()
            : undefined,
        cancelledAt:
          row.cancelledAt !== null ? row.cancelledAt.toISOString() : undefined,
      };
    });
  };

  return { listRequesterFreeRequests };
};

const prismaFreeRequestQueries = createFreeRequestQueries({
  expirePendingForRequester: async ({ requesterUserId, cutoff, expiredAt }) => {
    const prisma = await loadPrisma();

    return await prisma.$transaction(async (tx) => {
      const staleRows = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id"
        FROM "free_requests"
        WHERE
          "requester_user_id" = ${requesterUserId}
          AND "status" = 'pending'
          AND "created_at" <= ${cutoff}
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
          updatedAt: expiredAt,
        },
      });

      if (updated.count === 0) {
        return 0;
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
    });
  },
  findRequestsForRequester: async (requesterUserId) => {
    const prisma = await loadPrisma();

    const rows = await prisma.freeRequest.findMany({
      where: { requesterUserId },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        listingId: true,
        listingTitleSnapshot: true,
        listingUnitSnapshot: true,
        quantity: true,
        note: true,
        status: true,
        rejectionReason: true,
        createdAt: true,
        expiresAt: true,
        decidedAt: true,
        cancelledAt: true,
        listing: {
          select: {
            photos: {
              orderBy: { sortOrder: "asc" },
              take: 1,
              select: { storageKey: true },
            },
            regency: {
              select: { name: true },
            },
          },
        },
        supplier: {
          select: {
            name: true,
            supplierProfile: {
              select: {
                verificationStatus: true,
                activeSubmission: {
                  select: {
                    businessName: true,
                    whatsappNumber: true,
                    regency: {
                      select: { name: true },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

    return rows.map((row): RawRequesterFreeRequestRow => {
      const profile = row.supplier.supplierProfile;
      const activeSubmission = profile?.activeSubmission ?? null;
      const primaryPhoto = row.listing.photos.at(0);

      return {
        id: row.id,
        listingId: row.listingId,
        listingTitleSnapshot: row.listingTitleSnapshot,
        listingUnitSnapshot: row.listingUnitSnapshot,
        quantity: row.quantity,
        note: row.note,
        status: row.status,
        rejectionReason: row.rejectionReason,
        createdAt: row.createdAt,
        expiresAt: row.expiresAt,
        decidedAt: row.decidedAt,
        cancelledAt: row.cancelledAt,
        thumbnailStorageKey: primaryPhoto?.storageKey ?? null,
        supplierName: activeSubmission?.businessName ?? row.supplier.name,
        supplierLocation:
          activeSubmission?.regency.name ?? row.listing.regency.name,
        supplierVerified:
          profile?.verificationStatus === "verified" &&
          activeSubmission !== null,
        supplierWhatsapp: activeSubmission?.whatsappNumber ?? null,
      };
    });
  },
  buildThumbnailUrl: buildPublicThumbnailUrl,
  now: () => new Date(),
});

export const { listRequesterFreeRequests } = prismaFreeRequestQueries;
