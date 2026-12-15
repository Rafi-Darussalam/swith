import { z } from "zod";

import { DomainError } from "@/lib/errors";
import { hashIdentifier, logSecurityEvent } from "@/lib/logger";
import type { SecurityLogEntry } from "@/lib/logger";
import { checkRateLimit } from "@/lib/rate-limit";
import type { RateLimitCheckInput, RateLimitResult } from "@/lib/rate-limit";
import type { Prisma } from "@/generated/prisma/client";
import {
  findSupplierVerificationForFreeRequest,
  lockRequesterProfileForFreeRequest,
} from "@/modules/profile";
import type {
  RequesterProfileForFreeRequest,
  SupplierVerificationForFreeRequest,
} from "@/modules/profile";
import { withLockedListingForFreeRequest } from "@/modules/listing";
import type { LockedFreeRequestListing } from "@/modules/listing";
import type { AppUserRole } from "@/shared/schemas/auth.schema";
import { isRequesterProfileComplete } from "@/shared/schemas/profile";
import type { CreateFreeRequestInput } from "@/shared/schemas/free-request";

const HTTP_UNAUTHORIZED = 401;
const HTTP_FORBIDDEN = 403;
const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;
const HTTP_TOO_MANY_REQUESTS = 429;
const HTTP_UNPROCESSABLE_ENTITY = 422;

const RATE_LIMIT = 10;
const RATE_LIMIT_WINDOW_SECONDS = 10 * 60;
const MAX_PENDING_PER_REQUESTER = 5;
const MAX_PENDING_PER_LISTING = 20;
const REQUEST_EXPIRY_DAYS = 14;
const REQUESTER_CANCEL_COOLDOWN_SECONDS = 10 * 60;
const SECONDS_PER_DAY = 24 * 60 * 60;
const MS_PER_SECOND = 1000;
const MAX_QUANTITY = 1_000_000;

const LISTING_ID_SCHEMA = z.uuid("ID barang tidak valid");

export interface FreeRequestActor {
  userId: string;
  role: AppUserRole;
}

export interface FreeRequestOutput {
  id: string;
  listingId: string;
  quantity: number;
  note: string | null;
  status: "pending";
  expiresAt: string;
  createdAt: string;
}

export interface RequesterCancelledRequest {
  cancelledAt: Date;
}

export interface CreatePendingFreeRequestParams {
  listing: LockedFreeRequestListing;
  requesterUserId: string;
  requesterProfile: RequesterProfileForFreeRequest;
  quantity: number;
  note: string | null;
  createdAt: Date;
  expiresAt: Date;
}

export interface FreeRequestCreationUnitOfWork {
  listing: LockedFreeRequestListing | null;
  loadRequesterProfile: (
    userId: string,
  ) => Promise<RequesterProfileForFreeRequest | null>;
  findSupplierVerification: (
    supplierUserId: string,
  ) => Promise<SupplierVerificationForFreeRequest | null>;
  expirePendingRequests: (params: {
    requesterUserId: string;
    listingId: string;
    cutoff: Date;
    expiredAt: Date;
  }) => Promise<number>;
  countPendingForRequester: (requesterUserId: string) => Promise<number>;
  countPendingForListing: (listingId: string) => Promise<number>;
  countPendingForPair: (
    requesterUserId: string,
    listingId: string,
  ) => Promise<number>;
  findLatestRequesterCancellation: (
    requesterUserId: string,
    listingId: string,
  ) => Promise<RequesterCancelledRequest | null>;
  createPendingRequest: (
    params: CreatePendingFreeRequestParams,
  ) => Promise<FreeRequestOutput>;
}

export interface FreeRequestServiceDependencies {
  withCreationUnitOfWork: <T>(
    listingId: string,
    operation: (unitOfWork: FreeRequestCreationUnitOfWork) => Promise<T>,
  ) => Promise<T>;
  checkRateLimit: (input: RateLimitCheckInput) => Promise<RateLimitResult>;
  logSecurityEvent: (entry: SecurityLogEntry) => void;
  now: () => Date;
}

const isRequesterProfileCompleteForRequest = (
  profile: RequesterProfileForFreeRequest,
) =>
  isRequesterProfileComplete({
    name: profile.name,
    requesterType: profile.requesterType,
    regencyId: profile.regencyId,
    districtId: profile.districtId,
    whatsappNumber: profile.whatsappNumber,
  });

const isUniqueConstraintError = (
  error: unknown,
): error is { code: string } =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  (error.code === "P2002" || error.code === "23505");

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

    // US504 integration point: write/aggregate the supplier incoming-request
    // notification here, inside this transaction, after request + history.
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
  await withLockedListingForFreeRequest(listingId, async ({ tx, listing }) =>
    await operation(createPrismaUnitOfWork(tx, listing)),
  );

const createRateLimitKey = (userId: string) =>
  `free-request:create:user:${hashIdentifier(userId)}`;

const createProfileIncompleteError = () =>
  new DomainError({
    code: "PROFILE_INCOMPLETE",
    httpStatus: HTTP_FORBIDDEN,
    safeMessage:
      "Lengkapi profil Peminta sebelum mengajukan permintaan barang gratis.",
  });

const createQuotaExceededError = (message: string) =>
  new DomainError({
    code: "QUOTA_EXCEEDED",
    httpStatus: HTTP_CONFLICT,
    safeMessage: message,
  });

export const createFreeRequestService = (
  deps: FreeRequestServiceDependencies,
) => {
  const createFreeRequest = async (
    actor: FreeRequestActor,
    input: CreateFreeRequestInput,
    requestId: string,
  ): Promise<FreeRequestOutput> => {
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
        safeMessage: "Hanya akun Peminta yang dapat mengajukan permintaan.",
      });
    }

    const listingIdResult = LISTING_ID_SCHEMA.safeParse(input.listingId);
    const hasValidNoteType =
      input.note === undefined || typeof input.note === "string";
    const normalizedNote =
      typeof input.note === "string" ? input.note.trim() : null;

    if (
      !listingIdResult.success ||
      !Number.isSafeInteger(input.quantity) ||
      input.quantity < 1 ||
      input.quantity > MAX_QUANTITY ||
      !hasValidNoteType ||
      (normalizedNote !== null &&
        normalizedNote.length > 0 &&
        (normalizedNote.length < 2 || normalizedNote.length > 300))
    ) {
      throw new DomainError({
        code: "VALIDATION_ERROR",
        httpStatus: HTTP_UNPROCESSABLE_ENTITY,
        safeMessage: "Data permintaan barang gratis tidak valid.",
      });
    }

    let rateLimit: RateLimitResult;

    try {
      rateLimit = await deps.checkRateLimit({
        key: createRateLimitKey(actor.userId),
        limit: RATE_LIMIT,
        windowSeconds: RATE_LIMIT_WINDOW_SECONDS,
        requestId,
        actorId: actor.userId,
      });
    } catch {
      rateLimit = {
        allowed: false,
        unavailable: true,
        retryAfterSeconds: RATE_LIMIT_WINDOW_SECONDS,
      };
    }

    if (!rateLimit.allowed) {
      throw new DomainError({
        code: "RATE_LIMITED",
        httpStatus: HTTP_TOO_MANY_REQUESTS,
        safeMessage: rateLimit.unavailable
          ? "Layanan pembatasan pengajuan sedang tidak tersedia. Coba lagi nanti."
          : "Batas pengajuan tercapai. Silakan coba lagi setelah beberapa saat.",
        retryAfterSeconds: Math.max(
          1,
          rateLimit.retryAfterSeconds || RATE_LIMIT_WINDOW_SECONDS,
        ),
      });
    }

    try {
      const transactionResult = await deps.withCreationUnitOfWork(
        listingIdResult.data,
        async (unitOfWork) => {
          // Lock order: listing row (owned by listing module), then requester
          // profile row, then stale free-request rows. Listing closure already
          // locks the listing row before changing related requests.
          const listing = unitOfWork.listing;

          if (listing === null) {
            throw new DomainError({
              code: "NOT_FOUND",
              httpStatus: HTTP_NOT_FOUND,
              safeMessage: "Barang tidak ditemukan.",
            });
          }

          const requesterProfile = await unitOfWork.loadRequesterProfile(
            actor.userId,
          );

          if (
            requesterProfile === null ||
            !isRequesterProfileCompleteForRequest(requesterProfile)
          ) {
            throw createProfileIncompleteError();
          }

          if (listing.listingType !== "free") {
            throw new DomainError({
              code: "INVALID_STATE_TRANSITION",
              httpStatus: HTTP_CONFLICT,
              safeMessage:
                "Permintaan hanya dapat diajukan pada barang gratis.",
            });
          }

          if (listing.status === "closed") {
            throw new DomainError({
              code: "INVALID_STATE_TRANSITION",
              httpStatus: HTTP_CONFLICT,
              safeMessage:
                "Barang sudah ditutup dan tidak menerima permintaan baru.",
            });
          }

          if (
            listing.status === "out_of_stock" ||
            listing.stockQuantity <= 0 ||
            input.quantity > listing.stockQuantity
          ) {
            throw new DomainError({
              code: "STOCK_INSUFFICIENT",
              httpStatus: HTTP_CONFLICT,
              safeMessage:
                "Stok barang tidak mencukupi untuk jumlah permintaan ini.",
            });
          }

          const supplierVerification =
            await unitOfWork.findSupplierVerification(listing.supplierUserId);

          if (
            supplierVerification === null ||
            supplierVerification.verificationStatus !== "verified" ||
            !supplierVerification.hasActiveSubmission
          ) {
            throw new DomainError({
              code: "FORBIDDEN",
              httpStatus: HTTP_FORBIDDEN,
              safeMessage:
                "Barang dari Pemasok yang belum terverifikasi tidak menerima permintaan.",
            });
          }

          const now = deps.now();
          const expiryCutoff = new Date(
            now.getTime() - REQUEST_EXPIRY_DAYS * SECONDS_PER_DAY * MS_PER_SECOND,
          );

          await unitOfWork.expirePendingRequests({
            requesterUserId: actor.userId,
            listingId: listing.id,
            cutoff: expiryCutoff,
            expiredAt: now,
          });

          // Return business rejections instead of throwing inside the
          // transaction. This lets valid expiry transitions commit even when
          // the new request is denied by a quota or cooldown.
          const pendingForPair = await unitOfWork.countPendingForPair(
            actor.userId,
            listing.id,
          );

          if (pendingForPair > 0) {
            return {
              ok: false as const,
              error: createQuotaExceededError(
                "Anda sudah memiliki permintaan Menunggu untuk barang ini.",
              ),
            };
          }

          const pendingForRequester =
            await unitOfWork.countPendingForRequester(actor.userId);

          if (pendingForRequester >= MAX_PENDING_PER_REQUESTER) {
            return {
              ok: false as const,
              error: createQuotaExceededError(
                "Maksimal 5 permintaan Menunggu dapat dimiliki sekaligus.",
              ),
            };
          }

          const pendingForListing = await unitOfWork.countPendingForListing(
            listing.id,
          );

          if (pendingForListing >= MAX_PENDING_PER_LISTING) {
            return {
              ok: false as const,
              error: createQuotaExceededError(
                "Barang ini sudah mencapai batas 20 permintaan Menunggu.",
              ),
            };
          }

          const lastCancellation =
            await unitOfWork.findLatestRequesterCancellation(
              actor.userId,
              listing.id,
            );

          if (lastCancellation !== null) {
            const elapsedMs =
              now.getTime() - lastCancellation.cancelledAt.getTime();
            const cooldownMs =
              REQUESTER_CANCEL_COOLDOWN_SECONDS * MS_PER_SECOND;
            const remainingMs = cooldownMs - elapsedMs;

            if (remainingMs > 0) {
              return {
                ok: false as const,
                error: new DomainError({
                  code: "COOLDOWN_ACTIVE",
                  httpStatus: HTTP_TOO_MANY_REQUESTS,
                  safeMessage:
                    "Tunggu 10 menit setelah membatalkan permintaan sebelum mengajukan kembali pada barang ini.",
                  retryAfterSeconds: Math.max(
                    1,
                    Math.ceil(remainingMs / MS_PER_SECOND),
                  ),
                }),
              };
            }
          }

          const expiresAt = new Date(
            now.getTime() +
              REQUEST_EXPIRY_DAYS * SECONDS_PER_DAY * MS_PER_SECOND,
          );

          const created = await unitOfWork.createPendingRequest({
            listing,
            requesterUserId: actor.userId,
            requesterProfile,
            quantity: input.quantity,
            note: normalizedNote === "" ? null : normalizedNote,
            createdAt: now,
            expiresAt,
          });

          return { ok: true as const, data: created };
        },
      );

      if (!transactionResult.ok) {
        throw transactionResult.error;
      }

      const created = transactionResult.data;

      deps.logSecurityEvent({
        component: "free-request",
        actorId: actor.userId,
        event: "free_request.create.succeeded",
        outcome: "success",
        requestId,
        details: {
          freeRequestId: created.id,
          listingId: created.listingId,
        },
      });

      // Notification aggregation is intentionally left to US504. The
      // successful transaction result is the integration point for that task.
      return created;
    } catch (error) {
      if (error instanceof DomainError) {
        throw error;
      }

      if (isUniqueConstraintError(error)) {
        throw createQuotaExceededError(
          "Permintaan Menunggu untuk barang ini sudah ada.",
        );
      }

      deps.logSecurityEvent({
        component: "free-request",
        actorId: actor.userId,
        event: "free_request.create.failed",
        outcome: "error",
        requestId,
        details: {
          errorName: error instanceof Error ? error.name : "UnknownError",
        },
      });

      throw new DomainError({
        code: "INTERNAL_ERROR",
        httpStatus: 500,
        safeMessage:
          "Permintaan barang gratis belum dapat dibuat. Silakan coba lagi.",
      });
    }
  };

  return { createFreeRequest };
};

export const freeRequestService = createFreeRequestService({
  withCreationUnitOfWork: withPrismaCreationUnitOfWork,
  checkRateLimit,
  logSecurityEvent,
  now: () => new Date(),
});
