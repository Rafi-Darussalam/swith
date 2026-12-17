import { z } from "zod";

import { DomainError } from "@/lib/errors";
import type { SecurityLogDetailValue, SecurityLogEntry } from "@/lib/logger";
import type { RateLimitCheckInput, RateLimitResult } from "@/lib/rate-limit";
import type { LockedFreeRequestListing } from "@/modules/listing";
import type {
  RequesterProfileForFreeRequest,
  SupplierVerificationForFreeRequest,
} from "@/modules/profile";
import type { AppUserRole } from "@/shared/schemas/auth.schema";
import { isRequesterProfileComplete } from "@/shared/schemas/profile";
import type { CreateFreeRequestInput } from "@/shared/schemas/free-request";

const HTTP_BAD_REQUEST = 400;
const HTTP_UNAUTHORIZED = 401;
const HTTP_FORBIDDEN = 403;
const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;
const HTTP_UNPROCESSABLE_ENTITY = 422;
const HTTP_TOO_MANY_REQUESTS = 429;
const PENDING_PAIR_UNIQUE_CONSTRAINT =
  "uq_free_req_one_pending_per_requester_listing";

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
const REJECTION_REASON_SCHEMA = z
  .string()
  .trim()
  .max(300)
  .refine(
    (value) => value.length === 0 || value.length >= 2,
    "Alasan penolakan harus kosong atau berisi minimal 2 karakter",
  );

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

export interface FreeRequestForApproval {
  id: string;
  listingId: string;
  supplierUserId: string;
  quantity: number;
  requesterUserId: string;
  status:
    | "pending"
    | "approved"
    | "rejected"
    | "cancelled"
    | "expired"
    | "cancelled_by_supplier";
  expiresAt: Date;
}

export interface ApprovedFreeRequestOutput {
  id: string;
  listingId: string;
  status: "approved";
  decidedAt: string;
}

export interface RejectedFreeRequestOutput {
  id: string;
  listingId: string;
  status: "rejected";
  decidedAt: string;
}

export interface RequesterCancelledFreeRequestOutput {
  id: string;
  listingId: string;
  status: "cancelled";
  cancelledAt: string;
}

export interface CancelledFreeRequestApprovalOutput {
  id: string;
  listingId: string;
  status: "cancelled_by_supplier";
  cancelledAt: string;
}

export interface FreeRequestApprovalUnitOfWork {
  listing: LockedFreeRequestListing | null;
  freeRequest: FreeRequestForApproval | null;
  decrementListingStock: (params: {
    supplierUserId: string;
    expectedVersion: number;
    quantity: number;
    remainingStock: number;
  }) => Promise<boolean>;
  approvePendingRequest: (decidedAt: Date) => Promise<boolean>;
  rejectPendingRequest: (
    rejectionReason: string | null,
    decidedAt: Date,
  ) => Promise<boolean>;
  cancelApprovedRequest: (cancelledAt: Date) => Promise<boolean>;
  restoreListingStock: (params: {
    supplierUserId: string;
    expectedVersion: number;
    quantity: number;
    currentStatus: LockedFreeRequestListing["status"];
  }) => Promise<boolean>;
  expirePendingRequest: (expiredAt: Date) => Promise<boolean>;
  cancelPendingRequest: (cancelledAt: Date) => Promise<boolean>;
  createStatusHistory: (params: {
    actorType: "requester" | "supplier" | "system";
    actorUserId: string | null;
    fromStatus?: "pending" | "approved";
    toStatus:
      | "approved"
      | "rejected"
      | "cancelled"
      | "expired"
      | "cancelled_by_supplier";
    systemReason?: string | null;
    createdAt: Date;
  }) => Promise<void>;
}

export interface FreeRequestServiceDependencies {
  withCreationUnitOfWork: <T>(
    listingId: string,
    operation: (unitOfWork: FreeRequestCreationUnitOfWork) => Promise<T>,
  ) => Promise<T>;
  withApprovalUnitOfWork: <T>(
    freeRequestId: string,
    operation: (unitOfWork: FreeRequestApprovalUnitOfWork) => Promise<T>,
  ) => Promise<T>;
  checkRateLimit: (input: RateLimitCheckInput) => Promise<RateLimitResult>;
  hashActorId: (actorId: string) => string;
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

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const matchesPendingPairConstraint = (constraint: unknown): boolean => {
  if (typeof constraint === "string") {
    return constraint === PENDING_PAIR_UNIQUE_CONSTRAINT;
  }

  if (isRecord(constraint) && typeof constraint.index === "string") {
    return constraint.index === PENDING_PAIR_UNIQUE_CONSTRAINT;
  }

  return false;
};

const matchesPendingPairTarget = (target: unknown): boolean => {
  if (typeof target === "string") {
    return target === PENDING_PAIR_UNIQUE_CONSTRAINT;
  }

  if (!Array.isArray(target)) {
    return false;
  }

  if (target.length === 1 && target[0] === PENDING_PAIR_UNIQUE_CONSTRAINT) {
    return true;
  }

  return (
    target.length === 2 &&
    ((target[0] === "requester_user_id" && target[1] === "listing_id") ||
      (target[0] === "requesterUserId" && target[1] === "listingId"))
  );
};

const isPendingPairUniqueConstraintError = (error: unknown): boolean => {
  if (!isRecord(error) || typeof error.code !== "string") {
    return false;
  }

  if (error.code === "23505") {
    return matchesPendingPairConstraint(error.constraint);
  }

  if (error.code !== "P2002" || !isRecord(error.meta)) {
    return false;
  }

  const { meta } = error;

  if (matchesPendingPairConstraint(meta.constraint)) {
    return true;
  }

  if (matchesPendingPairTarget(meta.target)) {
    return meta.table === undefined || meta.table === "free_requests";
  }

  if (isRecord(meta.driverAdapterError)) {
    const { cause } = meta.driverAdapterError;

    if (
      isRecord(cause) &&
      cause.kind === "UniqueConstraintViolation" &&
      matchesPendingPairConstraint(cause.constraint)
    ) {
      return true;
    }
  }

  return false;
};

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
    httpStatus: HTTP_UNPROCESSABLE_ENTITY,
    safeMessage: message,
  });

type CreationTransactionOutcome =
  | { ok: true; data: FreeRequestOutput }
  | {
      ok: false;
      event: string;
      details: Record<string, SecurityLogDetailValue>;
      error: DomainError;
    };

const rejectTransaction = (
  event: string,
  details: Record<string, SecurityLogDetailValue>,
  error: DomainError,
): CreationTransactionOutcome => ({
  ok: false,
  event,
  details,
  error,
});

export const createFreeRequestService = (
  deps: FreeRequestServiceDependencies,
) => {
  const createFreeRequest = async (
    actor: FreeRequestActor,
    input: CreateFreeRequestInput,
    requestId: string,
  ): Promise<FreeRequestOutput> => {
    const logDenied = (
      event: string,
      details?: Record<string, SecurityLogDetailValue>,
      actorId: string = actor.userId,
    ) => {
      deps.logSecurityEvent({
        component: "free-request",
        actorId,
        event,
        outcome: "denied",
        requestId,
        details,
      });
    };

    if (actor.userId.trim().length === 0) {
      logDenied("free_request.create.unauthenticated", undefined, "anonymous");

      throw new DomainError({
        code: "UNAUTHENTICATED",
        httpStatus: HTTP_UNAUTHORIZED,
        safeMessage: "Silakan login terlebih dahulu.",
      });
    }

    if (actor.role !== "peminta") {
      logDenied("free_request.create.forbidden_role", { role: actor.role });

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
      logDenied("free_request.create.validation_failed", {
        hasValidListingId: listingIdResult.success,
      });

      throw new DomainError({
        code: "VALIDATION_ERROR",
        httpStatus: HTTP_BAD_REQUEST,
        safeMessage: "Data permintaan barang gratis tidak valid.",
      });
    }

    let rateLimit: RateLimitResult;

    try {
      rateLimit = await deps.checkRateLimit({
        key: `free-request:create:user:${deps.hashActorId(actor.userId)}`,
        limit: RATE_LIMIT,
        windowSeconds: RATE_LIMIT_WINDOW_SECONDS,
        requestId,
        actorId: actor.userId,
      });
    } catch (error) {
      deps.logSecurityEvent({
        component: "free-request",
        actorId: actor.userId,
        event: "free_request.create.rate_limit_check_failed",
        outcome: "error",
        requestId,
        details: {
          errorName: error instanceof Error ? error.name : "UnknownError",
        },
      });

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
      const transactionResult: CreationTransactionOutcome =
        await deps.withCreationUnitOfWork(
          listingIdResult.data,
          async (unitOfWork) => {
            // Lock order: listing row (owned by listing module), then requester
            // profile row, then stale free-request rows. Listing closure already
            // locks the listing row before changing related requests.
            const listing = unitOfWork.listing;

            if (listing === null) {
              logDenied("free_request.create.listing_not_found", {
                listingId: listingIdResult.data,
              });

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
              logDenied("free_request.create.profile_incomplete", {
                listingId: listing.id,
              });

              throw createProfileIncompleteError();
            }

            if (listing.listingType !== "free") {
              logDenied("free_request.create.listing_not_free", {
                listingId: listing.id,
                listingType: listing.listingType,
              });

              throw new DomainError({
                code: "INVALID_STATE_TRANSITION",
                httpStatus: HTTP_CONFLICT,
                safeMessage:
                  "Permintaan hanya dapat diajukan pada barang gratis.",
              });
            }

            if (listing.status === "closed") {
              logDenied("free_request.create.listing_closed", {
                listingId: listing.id,
                listingStatus: listing.status,
              });

              throw new DomainError({
                code: "INVALID_STATE_TRANSITION",
                httpStatus: HTTP_CONFLICT,
                safeMessage:
                  "Barang sudah ditutup dan tidak menerima permintaan baru.",
              });
            }

            if (listing.status === "out_of_stock") {
              logDenied("free_request.create.listing_out_of_stock", {
                listingId: listing.id,
                listingStatus: listing.status,
              });

              throw new DomainError({
                code: "INVALID_STATE_TRANSITION",
                httpStatus: HTTP_CONFLICT,
                safeMessage: "Barang sedang tidak menerima permintaan baru.",
              });
            }

            if (
              listing.stockQuantity <= 0 ||
              input.quantity > listing.stockQuantity
            ) {
              logDenied("free_request.create.stock_insufficient", {
                listingId: listing.id,
                requestedQuantity: input.quantity,
                stockQuantity: listing.stockQuantity,
              });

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
              logDenied("free_request.create.supplier_unverified", {
                listingId: listing.id,
                verificationStatus:
                  supplierVerification?.verificationStatus ?? "unsubmitted",
              });

              throw new DomainError({
                code: "FORBIDDEN",
                httpStatus: HTTP_FORBIDDEN,
                safeMessage:
                  "Barang dari Pemasok yang belum terverifikasi tidak menerima permintaan.",
              });
            }

            const now = deps.now();
            const expiryCutoff = new Date(
              now.getTime() -
                REQUEST_EXPIRY_DAYS * SECONDS_PER_DAY * MS_PER_SECOND,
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
              return rejectTransaction(
                "free_request.create.duplicate_pending_pair",
                { listingId: listing.id },
                createQuotaExceededError(
                  "Anda sudah memiliki permintaan Menunggu untuk barang ini.",
                ),
              );
            }

            const pendingForRequester =
              await unitOfWork.countPendingForRequester(actor.userId);

            if (pendingForRequester >= MAX_PENDING_PER_REQUESTER) {
              return rejectTransaction(
                "free_request.create.requester_quota_exceeded",
                {
                  listingId: listing.id,
                  pendingCount: pendingForRequester,
                },
                createQuotaExceededError(
                  "Maksimal 5 permintaan Menunggu dapat dimiliki sekaligus.",
                ),
              );
            }

            const pendingForListing = await unitOfWork.countPendingForListing(
              listing.id,
            );

            if (pendingForListing >= MAX_PENDING_PER_LISTING) {
              return rejectTransaction(
                "free_request.create.listing_quota_exceeded",
                {
                  listingId: listing.id,
                  pendingCount: pendingForListing,
                },
                createQuotaExceededError(
                  "Barang ini sudah mencapai batas 20 permintaan Menunggu.",
                ),
              );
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
                const retryAfterSeconds = Math.max(
                  1,
                  Math.ceil(remainingMs / MS_PER_SECOND),
                );

                return rejectTransaction(
                  "free_request.create.cooldown_active",
                  {
                    listingId: listing.id,
                    retryAfterSeconds,
                  },
                  new DomainError({
                    code: "COOLDOWN_ACTIVE",
                    httpStatus: HTTP_UNPROCESSABLE_ENTITY,
                    safeMessage:
                      "Tunggu 10 menit setelah membatalkan permintaan sebelum mengajukan kembali pada barang ini.",
                    retryAfterSeconds,
                  }),
                );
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
        logDenied(transactionResult.event, transactionResult.details);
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

      return created;
    } catch (error) {
      if (error instanceof DomainError) {
        throw error;
      }

      if (isPendingPairUniqueConstraintError(error)) {
        logDenied("free_request.create.duplicate_pending_pair", {
          listingId: listingIdResult.data,
          viaConstraint: true,
        });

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

  const approveFreeRequest = async (
    actor: FreeRequestActor,
    freeRequestId: string,
    requestId: string,
  ): Promise<ApprovedFreeRequestOutput> => {
    if (actor.userId.trim().length === 0) {
      throw new DomainError({
        code: "UNAUTHENTICATED",
        httpStatus: HTTP_UNAUTHORIZED,
        safeMessage: "Silakan login terlebih dahulu.",
      });
    }

    if (actor.role !== "pemasok") {
      deps.logSecurityEvent({
        component: "free-request",
        actorId: actor.userId,
        event: "free_request.approve.forbidden_role",
        outcome: "denied",
        requestId,
        details: { role: actor.role },
      });

      throw new DomainError({
        code: "FORBIDDEN",
        httpStatus: HTTP_FORBIDDEN,
        safeMessage:
          "Hanya Pemasok pemilik barang yang dapat menyetujui permintaan.",
      });
    }

    const idResult = z.uuid().safeParse(freeRequestId);

    if (!idResult.success) {
      throw new DomainError({
        code: "NOT_FOUND",
        httpStatus: HTTP_NOT_FOUND,
        safeMessage: "Permintaan tidak ditemukan.",
      });
    }

    try {
      const transactionResult = await deps.withApprovalUnitOfWork(
        idResult.data,
        async (unitOfWork) => {
          const { listing, freeRequest } = unitOfWork;

          if (listing === null || freeRequest === null) {
            return {
              ok: false as const,
              error: new DomainError({
                code: "NOT_FOUND",
                httpStatus: HTTP_NOT_FOUND,
                safeMessage: "Permintaan tidak ditemukan.",
              }),
            };
          }

          if (listing.supplierUserId !== actor.userId) {
            return {
              ok: false as const,
              error: new DomainError({
                code: "NOT_FOUND",
                httpStatus: HTTP_NOT_FOUND,
                safeMessage: "Permintaan tidak ditemukan.",
              }),
            };
          }

          // The persisted request-to-listing association is authoritative.
          if (
            freeRequest.listingId !== listing.id ||
            freeRequest.supplierUserId !== listing.supplierUserId
          ) {
            return {
              ok: false as const,
              error: new DomainError({
                code: "NOT_FOUND",
                httpStatus: HTTP_NOT_FOUND,
                safeMessage: "Permintaan tidak ditemukan.",
              }),
            };
          }

          if (freeRequest.status !== "pending") {
            return {
              ok: false as const,
              error: new DomainError({
                code: "ALREADY_DECIDED",
                httpStatus: HTTP_CONFLICT,
                safeMessage: "Permintaan ini sudah diputuskan.",
              }),
            };
          }

          const now = deps.now();

          // Return the error only after the transaction commits the expiry
          // transition and system history.
          if (freeRequest.expiresAt.getTime() <= now.getTime()) {
            const expired = await unitOfWork.expirePendingRequest(now);

            if (!expired) {
              throw new Error("Pending free request could not be expired");
            }

            await unitOfWork.createStatusHistory({
              actorType: "system",
              actorUserId: null,
              toStatus: "expired",
              systemReason: "request_expired",
              createdAt: now,
            });

            return {
              ok: false as const,
              error: new DomainError({
                code: "EXPIRED",
                httpStatus: HTTP_CONFLICT,
                safeMessage: "Masa berlaku permintaan ini sudah habis.",
              }),
            };
          }

          if (listing.listingType !== "free") {
            return {
              ok: false as const,
              error: new DomainError({
                code: "INVALID_STATE_TRANSITION",
                httpStatus: HTTP_CONFLICT,
                safeMessage:
                  "Hanya permintaan pada barang gratis yang dapat disetujui.",
              }),
            };
          }

          if (listing.status === "closed") {
            return {
              ok: false as const,
              error: new DomainError({
                code: "INVALID_STATE_TRANSITION",
                httpStatus: HTTP_CONFLICT,
                safeMessage:
                  "Barang sudah ditutup dan tidak dapat menerima persetujuan.",
              }),
            };
          }

          if (
            listing.status === "out_of_stock" ||
            listing.stockQuantity < freeRequest.quantity
          ) {
            return {
              ok: false as const,
              error: new DomainError({
                code: "STOCK_INSUFFICIENT",
                httpStatus: HTTP_CONFLICT,
                safeMessage:
                  "Stok barang tidak mencukupi untuk menyetujui permintaan ini.",
              }),
            };
          }

          const remainingStock = listing.stockQuantity - freeRequest.quantity;
          const stockUpdated = await unitOfWork.decrementListingStock({
            supplierUserId: listing.supplierUserId,
            expectedVersion: listing.version,
            quantity: freeRequest.quantity,
            remainingStock,
          });

          if (!stockUpdated) {
            // Abort the transaction; never persist a partial stock change.
            throw new Error("Locked listing stock update failed");
          }

          const requestApproved = await unitOfWork.approvePendingRequest(now);

          if (!requestApproved) {
            // Throw so the stock decrement is rolled back with the transaction.
            throw new Error("Locked free request approval failed");
          }

          await unitOfWork.createStatusHistory({
            actorType: "supplier",
            actorUserId: actor.userId,
            toStatus: "approved",
            createdAt: now,
          });

          return {
            ok: true as const,
            data: {
              id: freeRequest.id,
              listingId: freeRequest.listingId,
              status: "approved" as const,
              decidedAt: now.toISOString(),
            },
          };
        },
      );

      if (!transactionResult.ok) {
        throw transactionResult.error;
      }

      deps.logSecurityEvent({
        component: "free-request",
        actorId: actor.userId,
        event: "free_request.approve.succeeded",
        outcome: "success",
        requestId,
        details: {
          freeRequestId: transactionResult.data.id,
          listingId: transactionResult.data.listingId,
        },
      });

      return transactionResult.data;
    } catch (error) {
      if (error instanceof DomainError) {
        throw error;
      }

      deps.logSecurityEvent({
        component: "free-request",
        actorId: actor.userId,
        event: "free_request.approve.failed",
        outcome: "error",
        requestId,
        details: {
          freeRequestId: idResult.data,
          errorName: error instanceof Error ? error.name : "UnknownError",
        },
      });

      throw new DomainError({
        code: "INTERNAL_ERROR",
        httpStatus: 500,
        safeMessage: "Permintaan belum dapat disetujui. Silakan coba lagi.",
      });
    }
  };

  const rejectFreeRequest = async (
    actor: FreeRequestActor,
    freeRequestId: string,
    requestId: string,
    rejectionReason?: string | null,
  ): Promise<RejectedFreeRequestOutput> => {
    if (actor.userId.trim().length === 0) {
      throw new DomainError({
        code: "UNAUTHENTICATED",
        httpStatus: HTTP_UNAUTHORIZED,
        safeMessage: "Silakan login terlebih dahulu.",
      });
    }

    if (actor.role !== "pemasok") {
      deps.logSecurityEvent({
        component: "free-request",
        actorId: actor.userId,
        event: "free_request.reject.forbidden_role",
        outcome: "denied",
        requestId,
        details: { role: actor.role },
      });

      throw new DomainError({
        code: "FORBIDDEN",
        httpStatus: HTTP_FORBIDDEN,
        safeMessage:
          "Hanya Pemasok pemilik barang yang dapat menolak permintaan.",
      });
    }

    const reasonResult = REJECTION_REASON_SCHEMA.nullable()
      .optional()
      .safeParse(rejectionReason);

    if (!reasonResult.success) {
      throw new DomainError({
        code: "VALIDATION_ERROR",
        httpStatus: HTTP_UNPROCESSABLE_ENTITY,
        safeMessage: "Alasan penolakan tidak valid.",
      });
    }

    // Whitespace-only input has the same meaning as an omitted reason.
    const normalizedReason =
      reasonResult.data !== undefined &&
      reasonResult.data !== null &&
      reasonResult.data.length > 0
        ? reasonResult.data
        : null;

    const idResult = z.uuid().safeParse(freeRequestId);

    if (!idResult.success) {
      throw new DomainError({
        code: "NOT_FOUND",
        httpStatus: HTTP_NOT_FOUND,
        safeMessage: "Permintaan tidak ditemukan.",
      });
    }

    try {
      const transactionResult = await deps.withApprovalUnitOfWork(
        idResult.data,
        async (unitOfWork) => {
          const { listing, freeRequest } = unitOfWork;

          if (listing === null || freeRequest === null) {
            return {
              ok: false as const,
              error: new DomainError({
                code: "NOT_FOUND",
                httpStatus: HTTP_NOT_FOUND,
                safeMessage: "Permintaan tidak ditemukan.",
              }),
            };
          }

          if (listing.supplierUserId !== actor.userId) {
            return {
              ok: false as const,
              error: new DomainError({
                code: "NOT_FOUND",
                httpStatus: HTTP_NOT_FOUND,
                safeMessage: "Permintaan tidak ditemukan.",
              }),
            };
          }

          // The persisted request-to-listing association is authoritative.
          if (
            freeRequest.listingId !== listing.id ||
            freeRequest.supplierUserId !== listing.supplierUserId
          ) {
            return {
              ok: false as const,
              error: new DomainError({
                code: "NOT_FOUND",
                httpStatus: HTTP_NOT_FOUND,
                safeMessage: "Permintaan tidak ditemukan.",
              }),
            };
          }

          if (freeRequest.status !== "pending") {
            return {
              ok: false as const,
              error: new DomainError({
                code: "ALREADY_DECIDED",
                httpStatus: HTTP_CONFLICT,
                safeMessage: "Permintaan ini sudah diputuskan.",
              }),
            };
          }

          const now = deps.now();

          // Keep the expiry transition and its system history committed before
          // returning the domain error to the caller (SR-053).
          if (freeRequest.expiresAt.getTime() <= now.getTime()) {
            const expired = await unitOfWork.expirePendingRequest(now);

            if (!expired) {
              throw new Error("Pending free request could not be expired");
            }

            await unitOfWork.createStatusHistory({
              actorType: "system",
              actorUserId: null,
              toStatus: "expired",
              systemReason: "request_expired",
              createdAt: now,
            });

            return {
              ok: false as const,
              error: new DomainError({
                code: "EXPIRED",
                httpStatus: HTTP_CONFLICT,
                safeMessage: "Masa berlaku permintaan ini sudah habis.",
              }),
            };
          }

          const requestRejected = await unitOfWork.rejectPendingRequest(
            normalizedReason,
            now,
          );

          if (!requestRejected) {
            // Throw so no decision/history can commit without the conditional
            // pending -> rejected transition.
            throw new Error("Locked free request rejection failed");
          }

          await unitOfWork.createStatusHistory({
            actorType: "supplier",
            actorUserId: actor.userId,
            toStatus: "rejected",
            createdAt: now,
          });

          return {
            ok: true as const,
            data: {
              id: freeRequest.id,
              listingId: freeRequest.listingId,
              status: "rejected" as const,
              decidedAt: now.toISOString(),
            },
          };
        },
      );

      if (!transactionResult.ok) {
        throw transactionResult.error;
      }

      deps.logSecurityEvent({
        component: "free-request",
        actorId: actor.userId,
        event: "free_request.reject.succeeded",
        outcome: "success",
        requestId,
        details: {
          freeRequestId: transactionResult.data.id,
          listingId: transactionResult.data.listingId,
        },
      });

      return transactionResult.data;
    } catch (error) {
      if (error instanceof DomainError) {
        throw error;
      }

      deps.logSecurityEvent({
        component: "free-request",
        actorId: actor.userId,
        event: "free_request.reject.failed",
        outcome: "error",
        requestId,
        details: {
          freeRequestId: idResult.data,
          errorName: error instanceof Error ? error.name : "UnknownError",
        },
      });

      throw new DomainError({
        code: "INTERNAL_ERROR",
        httpStatus: 500,
        safeMessage: "Permintaan belum dapat ditolak. Silakan coba lagi.",
      });
    }
  };


  const cancelFreeRequest = async (
    actor: FreeRequestActor,
    freeRequestId: string,
    requestId: string,
  ): Promise<RequesterCancelledFreeRequestOutput> => {
    if (actor.userId.trim().length === 0) {
      throw new DomainError({
        code: "UNAUTHENTICATED",
        httpStatus: HTTP_UNAUTHORIZED,
        safeMessage: "Silakan login terlebih dahulu.",
      });
    }

    if (actor.role !== "peminta") {
      deps.logSecurityEvent({
        component: "free-request",
        actorId: actor.userId,
        event: "free_request.cancel.forbidden_role",
        outcome: "denied",
        requestId,
        details: { role: actor.role },
      });

      throw new DomainError({
        code: "FORBIDDEN",
        httpStatus: HTTP_FORBIDDEN,
        safeMessage: "Hanya Peminta yang dapat membatalkan permintaannya.",
      });
    }

    const idResult = z.uuid().safeParse(freeRequestId);

    if (!idResult.success) {
      throw new DomainError({
        code: "NOT_FOUND",
        httpStatus: HTTP_NOT_FOUND,
        safeMessage: "Permintaan tidak ditemukan.",
      });
    }

    try {
      const transactionResult = await deps.withApprovalUnitOfWork(
        idResult.data,
        async (unitOfWork) => {
          const { listing, freeRequest } = unitOfWork;

          if (
            listing === null ||
            freeRequest === null ||
            freeRequest.listingId !== listing.id ||
            freeRequest.supplierUserId !== listing.supplierUserId ||
            freeRequest.requesterUserId !== actor.userId
          ) {
            return {
              ok: false as const,
              error: new DomainError({
                code: "NOT_FOUND",
                httpStatus: HTTP_NOT_FOUND,
                safeMessage: "Permintaan tidak ditemukan.",
              }),
            };
          }

          if (freeRequest.status === "expired") {
            return {
              ok: false as const,
              error: new DomainError({
                code: "EXPIRED",
                httpStatus: HTTP_CONFLICT,
                safeMessage: "Masa berlaku permintaan ini sudah habis.",
              }),
            };
          }

          if (freeRequest.status !== "pending") {
            return {
              ok: false as const,
              error: new DomainError({
                code: "ALREADY_DECIDED",
                httpStatus: HTTP_CONFLICT,
                safeMessage: "Permintaan ini sudah diputuskan.",
              }),
            };
          }

          const now = deps.now();

          // Commit expiry, history, and notification before surfacing EXPIRED.
          if (freeRequest.expiresAt.getTime() <= now.getTime()) {
            const expired = await unitOfWork.expirePendingRequest(now);

            if (!expired) {
              throw new Error("Pending free request could not be expired");
            }

            await unitOfWork.createStatusHistory({
              actorType: "system",
              actorUserId: null,
              fromStatus: "pending",
              toStatus: "expired",
              systemReason: "request_expired",
              createdAt: now,
            });

            return {
              ok: false as const,
              error: new DomainError({
                code: "EXPIRED",
                httpStatus: HTTP_CONFLICT,
                safeMessage: "Masa berlaku permintaan ini sudah habis.",
              }),
            };
          }

          const cancelled = await unitOfWork.cancelPendingRequest(now);

          if (!cancelled) {
            return {
              ok: false as const,
              error: new DomainError({
                code: "ALREADY_DECIDED",
                httpStatus: HTTP_CONFLICT,
                safeMessage: "Permintaan ini sudah diputuskan.",
              }),
            };
          }

          await unitOfWork.createStatusHistory({
            actorType: "requester",
            actorUserId: actor.userId,
            fromStatus: "pending",
            toStatus: "cancelled",
            createdAt: now,
          });

          return {
            ok: true as const,
            data: {
              id: freeRequest.id,
              listingId: freeRequest.listingId,
              status: "cancelled" as const,
              cancelledAt: now.toISOString(),
            },
          };
        },
      );

      if (!transactionResult.ok) {
        throw transactionResult.error;
      }

      deps.logSecurityEvent({
        component: "free-request",
        actorId: actor.userId,
        event: "free_request.cancel.succeeded",
        outcome: "success",
        requestId,
        details: {
          freeRequestId: transactionResult.data.id,
          listingId: transactionResult.data.listingId,
        },
      });

      return transactionResult.data;
    } catch (error) {
      if (error instanceof DomainError) {
        throw error;
      }

      deps.logSecurityEvent({
        component: "free-request",
        actorId: actor.userId,
        event: "free_request.cancel.failed",
        outcome: "error",
        requestId,
        details: {
          freeRequestId: idResult.data,
          errorName: error instanceof Error ? error.name : "UnknownError",
        },
      });

      throw new DomainError({
        code: "INTERNAL_ERROR",
        httpStatus: 500,
        safeMessage: "Permintaan belum dapat dibatalkan. Silakan coba lagi.",
      });
    }
  };

  const cancelFreeRequestApproval = async (
    actor: FreeRequestActor,
    freeRequestId: string,
    requestId: string,
  ): Promise<CancelledFreeRequestApprovalOutput> => {
    if (actor.userId.trim().length === 0) {
      throw new DomainError({
        code: "UNAUTHENTICATED",
        httpStatus: HTTP_UNAUTHORIZED,
        safeMessage: "Silakan login terlebih dahulu.",
      });
    }

    if (actor.role !== "pemasok") {
      deps.logSecurityEvent({
        component: "free-request",
        actorId: actor.userId,
        event: "free_request.approval_cancel.forbidden_role",
        outcome: "denied",
        requestId,
        details: { role: actor.role },
      });

      throw new DomainError({
        code: "FORBIDDEN",
        httpStatus: HTTP_FORBIDDEN,
        safeMessage:
          "Hanya Pemasok pemilik barang yang dapat membatalkan persetujuan.",
      });
    }

    const idResult = z.uuid().safeParse(freeRequestId);

    if (!idResult.success) {
      throw new DomainError({
        code: "NOT_FOUND",
        httpStatus: HTTP_NOT_FOUND,
        safeMessage: "Permintaan tidak ditemukan.",
      });
    }

    try {
      const transactionResult = await deps.withApprovalUnitOfWork(
        idResult.data,
        async (unitOfWork) => {
          const { listing, freeRequest } = unitOfWork;

          if (listing === null || freeRequest === null) {
            return {
              ok: false as const,
              error: new DomainError({
                code: "NOT_FOUND",
                httpStatus: HTTP_NOT_FOUND,
                safeMessage: "Permintaan tidak ditemukan.",
              }),
            };
          }

          if (listing.supplierUserId !== actor.userId) {
            return {
              ok: false as const,
              error: new DomainError({
                code: "NOT_FOUND",
                httpStatus: HTTP_NOT_FOUND,
                safeMessage: "Permintaan tidak ditemukan.",
              }),
            };
          }

          if (
            freeRequest.listingId !== listing.id ||
            freeRequest.supplierUserId !== listing.supplierUserId
          ) {
            return {
              ok: false as const,
              error: new DomainError({
                code: "NOT_FOUND",
                httpStatus: HTTP_NOT_FOUND,
                safeMessage: "Permintaan tidak ditemukan.",
              }),
            };
          }

          if (freeRequest.status !== "approved") {
            return {
              ok: false as const,
              error: new DomainError({
                code: "ALREADY_DECIDED",
                httpStatus: HTTP_CONFLICT,
                safeMessage:
                  "Hanya persetujuan yang masih aktif yang dapat dibatalkan.",
              }),
            };
          }

          if (listing.listingType !== "free") {
            return {
              ok: false as const,
              error: new DomainError({
                code: "INVALID_STATE_TRANSITION",
                httpStatus: HTTP_CONFLICT,
                safeMessage:
                  "Pembatalan persetujuan hanya berlaku untuk barang gratis.",
              }),
            };
          }

          const now = deps.now();

          // The transition is the gate for stock restoration. A failed
          // conditional update must never proceed to the listing update.
          const requestCancelled = await unitOfWork.cancelApprovedRequest(now);

          if (!requestCancelled) {
            return {
              ok: false as const,
              error: new DomainError({
                code: "ALREADY_DECIDED",
                httpStatus: HTTP_CONFLICT,
                safeMessage:
                  "Persetujuan ini sudah dibatalkan atau berubah status.",
              }),
            };
          }

          const stockRestored = await unitOfWork.restoreListingStock({
            supplierUserId: listing.supplierUserId,
            expectedVersion: listing.version,
            quantity: freeRequest.quantity,
            currentStatus: listing.status,
          });

          if (!stockRestored) {
            // Throw to roll the status transition back with the stock update.
            throw new Error("Locked free listing stock restoration failed");
          }

          await unitOfWork.createStatusHistory({
            actorType: "supplier",
            actorUserId: actor.userId,
            fromStatus: "approved",
            toStatus: "cancelled_by_supplier",
            createdAt: now,
          });

          return {
            ok: true as const,
            data: {
              id: freeRequest.id,
              listingId: freeRequest.listingId,
              status: "cancelled_by_supplier" as const,
              cancelledAt: now.toISOString(),
            },
          };
        },
      );

      if (!transactionResult.ok) {
        throw transactionResult.error;
      }

      deps.logSecurityEvent({
        component: "free-request",
        actorId: actor.userId,
        event: "free_request.approval_cancel.succeeded",
        outcome: "success",
        requestId,
        details: {
          freeRequestId: transactionResult.data.id,
          listingId: transactionResult.data.listingId,
        },
      });

      return transactionResult.data;
    } catch (error) {
      if (error instanceof DomainError) {
        throw error;
      }

      deps.logSecurityEvent({
        component: "free-request",
        actorId: actor.userId,
        event: "free_request.approval_cancel.failed",
        outcome: "error",
        requestId,
        details: {
          freeRequestId: idResult.data,
          errorName: error instanceof Error ? error.name : "UnknownError",
        },
      });

      throw new DomainError({
        code: "INTERNAL_ERROR",
        httpStatus: 500,
        safeMessage: "Persetujuan belum dapat dibatalkan. Silakan coba lagi.",
      });
    }
  };

  return {
    createFreeRequest,
    approveFreeRequest,
    rejectFreeRequest,
    cancelFreeRequest,
    cancelFreeRequestApproval,
  };
};
