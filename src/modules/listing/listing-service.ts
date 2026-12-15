import { randomUUID } from "node:crypto";

import type { Prisma } from "@/generated/prisma/client";

import { DomainError } from "@/lib/errors";
import { logSecurityEvent } from "@/lib/logger";
import type { SecurityLogEntry } from "@/lib/logger";
import type {
  AppUserRole,
  SupplierVerificationStatus,
} from "@/shared/schemas/auth.schema";
import type {
  CreateListingInput,
  ListingCategory,
  ListingPhotoInput,
  ListingPhotoMimeType,
  ListingStatus,
  ListingType,
  UpdateListingInput,
} from "@/shared/schemas/listing";

const HTTP_BAD_REQUEST = 400;
const HTTP_FORBIDDEN = 403;
const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;
const HTTP_UNPROCESSABLE_ENTITY = 422;
const PUBLIC_LISTINGS_BUCKET = "public-listings";
const SYSTEM_CLOSE_REJECTION_REASON = "Postingan ditutup oleh pemasok.";
const ACTIVE_ORDER_STATUSES = ["pending_payment", "paid", "disputed"] as const;
const ACTIVE_FREE_REQUEST_STATUSES = ["pending", "approved"] as const;

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

export interface ListingActor {
  userId: string;
  role: AppUserRole;
}

export interface SupplierVerificationRecord {
  verificationStatus: SupplierVerificationStatus;
  hasActiveSubmission: boolean;
}

export interface CreatedListingPhotoOutput {
  id: string;
  storageKey: string;
  mimeType: ListingPhotoMimeType;
  sizeBytes: number;
  sortOrder: number;
}

export interface SupplierListingPhotoOutput extends CreatedListingPhotoOutput {
  publicUrl: string;
}

export interface CreateListingOutput {
  id: string;
  category: ListingCategory;
  listingType: ListingType;
  title: string;
  description: string;
  stockQuantity: number;
  unit: string;
  pricePerUnit: number | null;
  regencyId: string;
  districtId: string;
  status: "active";
  version: number;
  createdAt: string;
  photos: CreatedListingPhotoOutput[];
}

export interface SupplierListingItem {
  id: string;
  category: ListingCategory;
  listingType: ListingType;
  title: string;
  description: string;
  stockQuantity: number;
  unit: string;
  pricePerUnit: number | null;
  regencyId: string;
  regencyName: string;
  districtId: string;
  districtName: string;
  status: ListingStatus;
  version: number;
  thumbnailUrl: string | null;
  closedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SupplierListingDetail extends SupplierListingItem {
  hasActiveTransactions: boolean;
  photos: SupplierListingPhotoOutput[];
}

export interface OwnedListingLookupRecord {
  supplierUserId: string;
  listing: SupplierListingDetail;
}

export type UpdateListingLockResult =
  | { status: "updated"; listing: SupplierListingDetail }
  | {
      status: "stale_version";
      currentStockQuantity: number;
      currentVersion: number;
    };

export interface CloseListingOutput {
  id: string;
  status: "closed";
  closedAt: string;
  rejectedFreeRequestCount: number;
}

export interface ListingServiceDependencies {
  findSupplierVerification: (
    userId: string,
  ) => Promise<SupplierVerificationRecord | null>;
  isValidRegion: (regencyId: string, districtId: string) => Promise<boolean>;
  insertListing: (params: {
    supplierUserId: string;
    category: ListingCategory;
    listingType: ListingType;
    title: string;
    description: string;
    stockQuantity: number;
    unit: string;
    pricePerUnit: number | null;
    regencyId: string;
    districtId: string;
    photos: ListingPhotoInput[];
  }) => Promise<CreateListingOutput>;
  findListingsBySupplier: (
    supplierUserId: string,
  ) => Promise<SupplierListingItem[]>;
  findListingByIdForOwnership: (
    listingId: string,
  ) => Promise<OwnedListingLookupRecord | null>;
  updateListingWithOptimisticLock: (params: {
    listingId: string;
    supplierUserId: string;
    expectedVersion: number;
    category: ListingCategory;
    listingType: ListingType;
    title: string;
    description: string;
    stockQuantity: number;
    unit: string;
    pricePerUnit: number | null;
    regencyId: string;
    districtId: string;
    nextStatus: ListingStatus;
    photos: ListingPhotoInput[];
  }) => Promise<UpdateListingLockResult>;
  closeListingAtomically: (params: {
    listingId: string;
    supplierUserId: string;
    listingTitle: string;
  }) => Promise<CloseListingOutput | null>;
  logSecurityEvent: (entry: SecurityLogEntry) => void;
}

export const assertListingAcceptsTransactions = (listing: {
  status: ListingStatus;
  stockQuantity: number;
}) => {
  if (listing.status === "closed") {
    throw new DomainError({
      code: "INVALID_STATE_TRANSITION",
      httpStatus: HTTP_CONFLICT,
      safeMessage:
        "Postingan sudah ditutup dan tidak menerima pesanan atau permintaan baru.",
    });
  }

  if (listing.status === "out_of_stock" || listing.stockQuantity <= 0) {
    throw new DomainError({
      code: "STOCK_INSUFFICIENT",
      httpStatus: HTTP_CONFLICT,
      safeMessage: "Stok barang sedang habis.",
    });
  }
};

export const resolveListingPhotoUrl = (storageKey: string) => {
  const supabaseUrl = process.env.SUPABASE_URL?.trim();

  if (supabaseUrl !== undefined && supabaseUrl.length > 0) {
    const baseUrl = supabaseUrl.replace(/\/+$/u, "");

    return `${baseUrl}/storage/v1/object/public/${PUBLIC_LISTINGS_BUCKET}/${storageKey}`;
  }

  return `/local-storage/${PUBLIC_LISTINGS_BUCKET}/${storageKey}`;
};

const hasDuplicateStorageKey = (photos: ListingPhotoInput[]) => {
  const seen = new Set<string>();

  for (const photo of photos) {
    if (seen.has(photo.storageKey)) {
      return true;
    }

    seen.add(photo.storageKey);
  }

  return false;
};

export const createListingService = (deps: ListingServiceDependencies) => {
  const assertVerifiedSupplier = async (
    actor: ListingActor,
    eventPrefix: string,
    requestId: string,
  ) => {
    if (actor.role !== "pemasok") {
      deps.logSecurityEvent({
        component: "listing",
        actorId: actor.userId,
        event: `${eventPrefix}.forbidden_role`,
        outcome: "denied",
        requestId,
        details: { role: actor.role },
      });

      throw new DomainError({
        code: "FORBIDDEN",
        httpStatus: HTTP_FORBIDDEN,
        safeMessage: "Hanya akun Pemasok yang dapat mengelola postingan.",
      });
    }

    const verification = await deps.findSupplierVerification(actor.userId);

    if (
      verification === null ||
      verification.verificationStatus !== "verified" ||
      !verification.hasActiveSubmission
    ) {
      deps.logSecurityEvent({
        component: "listing",
        actorId: actor.userId,
        event: `${eventPrefix}.supplier_unverified`,
        outcome: "denied",
        requestId,
        details: {
          verificationStatus: verification?.verificationStatus ?? "unsubmitted",
        },
      });

      throw new DomainError({
        code: "SUPPLIER_UNVERIFIED",
        httpStatus: HTTP_FORBIDDEN,
        safeMessage:
          "Hanya Pemasok terverifikasi yang dapat mengelola postingan.",
      });
    }
  };

  const validateListingPayload = async (input: {
    listingType: ListingType;
    pricePerUnit?: number | null;
    photos: ListingPhotoInput[];
    regencyId: string;
    districtId: string;
  }) => {
    if (
      input.listingType === "paid" &&
      (input.pricePerUnit === null || input.pricePerUnit === undefined)
    ) {
      throw new DomainError({
        code: "VALIDATION_ERROR",
        httpStatus: HTTP_BAD_REQUEST,
        safeMessage: "Harga per satuan wajib diisi untuk barang berbayar.",
        fieldErrors: {
          pricePerUnit: ["Harga per satuan wajib diisi untuk barang berbayar."],
        },
      });
    }

    if (
      input.listingType === "free" &&
      input.pricePerUnit !== null &&
      input.pricePerUnit !== undefined
    ) {
      throw new DomainError({
        code: "VALIDATION_ERROR",
        httpStatus: HTTP_BAD_REQUEST,
        safeMessage: "Barang gratis tidak boleh memiliki harga.",
        fieldErrors: {
          pricePerUnit: ["Barang gratis tidak boleh memiliki harga."],
        },
      });
    }

    if (hasDuplicateStorageKey(input.photos)) {
      throw new DomainError({
        code: "VALIDATION_ERROR",
        httpStatus: HTTP_BAD_REQUEST,
        safeMessage: "Foto barang tidak boleh duplikat.",
        fieldErrors: {
          photos: ["Foto barang tidak boleh duplikat."],
        },
      });
    }

    const isRegionValid = await deps.isValidRegion(
      input.regencyId,
      input.districtId,
    );

    if (!isRegionValid) {
      throw new DomainError({
        code: "VALIDATION_ERROR",
        httpStatus: HTTP_BAD_REQUEST,
        safeMessage:
          "Kota/kabupaten atau kecamatan tidak valid atau tidak sesuai.",
        fieldErrors: {
          districtId: ["Kecamatan tidak sesuai dengan kota/kabupaten dipilih."],
        },
      });
    }

    return input.listingType === "paid" ? (input.pricePerUnit ?? null) : null;
  };

  const loadOwnedListing = async (
    actor: ListingActor,
    listingId: string,
    eventPrefix: string,
    requestId: string,
  ) => {
    if (!UUID_REGEX.test(listingId)) {
      throw new DomainError({
        code: "NOT_FOUND",
        httpStatus: HTTP_NOT_FOUND,
        safeMessage: "Postingan tidak ditemukan.",
      });
    }

    const record = await deps.findListingByIdForOwnership(listingId);

    if (record === null) {
      throw new DomainError({
        code: "NOT_FOUND",
        httpStatus: HTTP_NOT_FOUND,
        safeMessage: "Postingan tidak ditemukan.",
      });
    }

    if (record.supplierUserId !== actor.userId) {
      deps.logSecurityEvent({
        component: "listing",
        actorId: actor.userId,
        event: `${eventPrefix}.forbidden_owner`,
        outcome: "denied",
        requestId,
        details: { listingId },
      });

      throw new DomainError({
        code: "FORBIDDEN",
        httpStatus: HTTP_FORBIDDEN,
        safeMessage: "Anda tidak memiliki izin untuk mengakses postingan ini.",
      });
    }

    return record.listing;
  };

  const createListing = async (
    actor: ListingActor,
    input: CreateListingInput,
    requestId: string = randomUUID(),
  ) => {
    await assertVerifiedSupplier(actor, "listing.create", requestId);

    const pricePerUnit = await validateListingPayload(input);

    const created = await deps.insertListing({
      supplierUserId: actor.userId,
      category: input.category,
      listingType: input.listingType,
      title: input.title,
      description: input.description,
      stockQuantity: input.stockQuantity,
      unit: input.unit,
      pricePerUnit,
      regencyId: input.regencyId,
      districtId: input.districtId,
      photos: input.photos,
    });

    deps.logSecurityEvent({
      component: "listing",
      actorId: actor.userId,
      event: "listing.create.succeeded",
      outcome: "success",
      requestId,
      details: {
        listingId: created.id,
        listingType: created.listingType,
      },
    });

    return created;
  };

  const listSupplierListings = async (
    actor: ListingActor,
    requestId: string = randomUUID(),
  ) => {
    await assertVerifiedSupplier(actor, "listing.list_mine", requestId);

    return await deps.findListingsBySupplier(actor.userId);
  };

  const getSupplierListingById = async (
    actor: ListingActor,
    listingId: string,
    requestId: string = randomUUID(),
  ) => {
    await assertVerifiedSupplier(actor, "listing.read_owned", requestId);

    return await loadOwnedListing(
      actor,
      listingId,
      "listing.read_owned",
      requestId,
    );
  };

  const updateListing = async (
    actor: ListingActor,
    input: UpdateListingInput,
    requestId: string = randomUUID(),
  ) => {
    await assertVerifiedSupplier(actor, "listing.update", requestId);

    const existing = await loadOwnedListing(
      actor,
      input.listingId,
      "listing.update",
      requestId,
    );

    const isLockedFieldChanged =
      input.listingType !== existing.listingType ||
      input.unit !== existing.unit;

    if (isLockedFieldChanged && existing.hasActiveTransactions) {
      deps.logSecurityEvent({
        component: "listing",
        actorId: actor.userId,
        event: "listing.update.field_locked",
        outcome: "denied",
        requestId,
        details: { listingId: existing.id },
      });

      throw new DomainError({
        code: "FIELD_LOCKED",
        httpStatus: HTTP_UNPROCESSABLE_ENTITY,
        safeMessage:
          "Jenis penawaran dan satuan tidak dapat diubah selama ada pesanan atau permintaan aktif.",
      });
    }

    const pricePerUnit = await validateListingPayload(input);

    let nextStatus: ListingStatus = "active";

    if (existing.status === "closed") {
      nextStatus = "closed";
    } else if (input.stockQuantity === 0) {
      nextStatus = "out_of_stock";
    }

    const result = await deps.updateListingWithOptimisticLock({
      listingId: existing.id,
      supplierUserId: actor.userId,
      expectedVersion: input.expectedVersion,
      category: input.category,
      listingType: input.listingType,
      title: input.title,
      description: input.description,
      stockQuantity: input.stockQuantity,
      unit: input.unit,
      pricePerUnit,
      regencyId: input.regencyId,
      districtId: input.districtId,
      nextStatus,
      photos: input.photos,
    });

    if (result.status === "stale_version") {
      throw new DomainError({
        code: "STALE_VERSION",
        httpStatus: HTTP_CONFLICT,
        safeMessage:
          "Stok atau data barang telah berubah sejak formulir dimuat. Silakan periksa stok terbaru.",
        details: {
          currentStockQuantity: result.currentStockQuantity,
          currentVersion: result.currentVersion,
        },
      });
    }

    deps.logSecurityEvent({
      component: "listing",
      actorId: actor.userId,
      event: "listing.update.succeeded",
      outcome: "success",
      requestId,
      details: {
        listingId: result.listing.id,
        version: result.listing.version,
        status: result.listing.status,
      },
    });

    return result.listing;
  };

  const closeListing = async (
    actor: ListingActor,
    listingId: string,
    requestId: string = randomUUID(),
  ) => {
    await assertVerifiedSupplier(actor, "listing.close", requestId);

    const existing = await loadOwnedListing(
      actor,
      listingId,
      "listing.close",
      requestId,
    );

    if (existing.status === "closed") {
      throw new DomainError({
        code: "INVALID_STATE_TRANSITION",
        httpStatus: HTTP_CONFLICT,
        safeMessage: "Postingan sudah ditutup.",
      });
    }

    const closed = await deps.closeListingAtomically({
      listingId: existing.id,
      supplierUserId: actor.userId,
      listingTitle: existing.title,
    });

    if (closed === null) {
      throw new DomainError({
        code: "INVALID_STATE_TRANSITION",
        httpStatus: HTTP_CONFLICT,
        safeMessage: "Postingan sudah ditutup.",
      });
    }

    deps.logSecurityEvent({
      component: "listing",
      actorId: actor.userId,
      event: "listing.close.succeeded",
      outcome: "success",
      requestId,
      details: {
        listingId: closed.id,
        rejectedFreeRequestCount: closed.rejectedFreeRequestCount,
      },
    });

    return closed;
  };

  return {
    createListing,
    listSupplierListings,
    getSupplierListingById,
    updateListing,
    closeListing,
  };
};

const loadPrisma = async () => {
  const { prisma } = await import("@/lib/prisma");

  return prisma;
};

export interface LockedFreeRequestListing {
  id: string;
  supplierUserId: string;
  listingType: ListingType;
  status: ListingStatus;
  stockQuantity: number;
  version: number;
  title: string;
  unit: string;
}

interface LockedFreeRequestListingRow {
  id: string;
  supplier_user_id: string;
  listing_type: ListingType;
  status: ListingStatus;
  stock_quantity: number;
  version: number;
  title: string;
  unit: string;
}

/**
 * Locks and reads a listing row for a Free Request transaction.
 * Callers must acquire this lock before locking the associated free-request row.
 */
export const withLockedListingForFreeRequest = async <T>(
  listingId: string,
  operation: (context: {
    tx: Prisma.TransactionClient;
    listing: LockedFreeRequestListing | null;
  }) => Promise<T>,
): Promise<T> => {
  const prisma = await loadPrisma();

  return await prisma.$transaction(
    async (tx) => {
      const rows = await tx.$queryRaw<LockedFreeRequestListingRow[]>`
        SELECT
          "id",
          "supplier_user_id",
          "listing_type",
          "status",
          "stock_quantity",
          "version",
          "title",
          "unit"
        FROM "listings"
        WHERE "id" = ${listingId}::uuid
        FOR UPDATE
      `;

      const row = rows.at(0);
      const listing =
        row === undefined
          ? null
          : {
              id: row.id,
              supplierUserId: row.supplier_user_id,
              listingType: row.listing_type,
              status: row.status,
              stockQuantity: row.stock_quantity,
              version: row.version,
              title: row.title,
              unit: row.unit,
            };

      return await operation({ tx, listing });
    },
    {
      // Quota and approval locks may queue under concurrency.
      maxWait: 30_000,
      timeout: 60_000,
    },
  );
};

/**
 * Decrements stock only for the locked listing version. Listing status and
 * version are mutated here so Free Request code cannot bypass listing rules.
 */
export const decrementFreeListingStockForRequest = async (
  tx: Prisma.TransactionClient,
  params: {
    listingId: string;
    supplierUserId: string;
    expectedVersion: number;
    quantity: number;
    remainingStock: number;
  },
): Promise<boolean> => {
  const updated = await tx.listing.updateMany({
    where: {
      id: params.listingId,
      supplierUserId: params.supplierUserId,
      listingType: "free",
      status: "active",
      version: params.expectedVersion,
      stockQuantity: { gte: params.quantity },
    },
    data: {
      stockQuantity: { decrement: params.quantity },
      status: params.remainingStock === 0 ? "out_of_stock" : "active",
      version: { increment: 1 },
    },
  });

  return updated.count === 1;
};

/**
 * Restores stock only after the owning Free Request transaction has
 * successfully transitioned an approved request to cancelled_by_supplier.
 * The caller must hold the listing row lock before invoking this helper.
 */
export const restoreFreeListingStockForRequest = async (
  tx: Prisma.TransactionClient,
  params: {
    listingId: string;
    supplierUserId: string;
    expectedVersion: number;
    quantity: number;
    currentStatus: ListingStatus;
  },
): Promise<boolean> => {
  const nextStatus =
    params.currentStatus === "closed" ? "closed" : "active";
  const updated = await tx.listing.updateMany({
    where: {
      id: params.listingId,
      supplierUserId: params.supplierUserId,
      listingType: "free",
      status: params.currentStatus,
      version: params.expectedVersion,
    },
    data: {
      stockQuantity: { increment: params.quantity },
      status: nextStatus,
      version: { increment: 1 },
    },
  });

  return updated.count === 1;
};

export const listingService = createListingService({
  findSupplierVerification: async (userId) => {
    const prisma = await loadPrisma();

    const profile = await prisma.supplierProfile.findUnique({
      where: { userId },
      select: {
        verificationStatus: true,
        activeSubmissionId: true,
      },
    });

    if (profile === null) {
      return null;
    }

    return {
      verificationStatus: profile.verificationStatus,
      hasActiveSubmission: profile.activeSubmissionId !== null,
    };
  },

  isValidRegion: async (regencyId, districtId) => {
    const prisma = await loadPrisma();

    const count = await prisma.district.count({
      where: {
        id: districtId,
        regencyId,
        isActive: true,
        regency: { isActive: true },
      },
    });

    return count > 0;
  },

  insertListing: async (params) => {
    const prisma = await loadPrisma();

    const created = await prisma.listing.create({
      data: {
        supplierUserId: params.supplierUserId,
        category: params.category,
        listingType: params.listingType,
        title: params.title,
        description: params.description,
        stockQuantity: params.stockQuantity,
        unit: params.unit,
        pricePerUnit:
          params.pricePerUnit === null ? null : BigInt(params.pricePerUnit),
        regencyId: params.regencyId,
        districtId: params.districtId,
        status: "active",
        photos: {
          create: params.photos.map((photo, index) => ({
            storageKey: photo.storageKey,
            mimeType: photo.mimeType,
            sizeBytes: photo.sizeBytes,
            sortOrder: index + 1,
          })),
        },
      },
      include: {
        photos: {
          orderBy: { sortOrder: "asc" },
          select: {
            id: true,
            storageKey: true,
            mimeType: true,
            sizeBytes: true,
            sortOrder: true,
          },
        },
      },
    });

    return {
      id: created.id,
      category: created.category,
      listingType: created.listingType,
      title: created.title,
      description: created.description,
      stockQuantity: created.stockQuantity,
      unit: created.unit,
      pricePerUnit:
        created.pricePerUnit === null ? null : Number(created.pricePerUnit),
      regencyId: created.regencyId,
      districtId: created.districtId,
      status: "active",
      version: created.version,
      createdAt: created.createdAt.toISOString(),
      photos: created.photos.map((photo) => ({
        id: photo.id,
        storageKey: photo.storageKey,
        mimeType:
          photo.mimeType === "image/png"
            ? ("image/png" as const)
            : ("image/jpeg" as const),
        sizeBytes: photo.sizeBytes,
        sortOrder: photo.sortOrder,
      })),
    } satisfies CreateListingOutput;
  },

  findListingsBySupplier: async (supplierUserId) => {
    const prisma = await loadPrisma();

    const rows = await prisma.listing.findMany({
      where: { supplierUserId },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        category: true,
        listingType: true,
        title: true,
        description: true,
        stockQuantity: true,
        unit: true,
        pricePerUnit: true,
        regencyId: true,
        districtId: true,
        status: true,
        version: true,
        closedAt: true,
        createdAt: true,
        updatedAt: true,
        regency: { select: { name: true } },
        district: { select: { name: true } },
        photos: {
          orderBy: { sortOrder: "asc" },
          take: 1,
          select: { storageKey: true },
        },
      },
    });

    return rows.map((row) => {
      const [firstPhoto] = row.photos;

      return {
        id: row.id,
        category: row.category,
        listingType: row.listingType,
        title: row.title,
        description: row.description,
        stockQuantity: row.stockQuantity,
        unit: row.unit,
        pricePerUnit:
          row.pricePerUnit === null ? null : Number(row.pricePerUnit),
        regencyId: row.regencyId,
        regencyName: row.regency.name,
        districtId: row.districtId,
        districtName: row.district.name,
        status: row.status,
        version: row.version,
        thumbnailUrl:
          firstPhoto === undefined
            ? null
            : resolveListingPhotoUrl(firstPhoto.storageKey),
        closedAt: row.closedAt === null ? null : row.closedAt.toISOString(),
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      } satisfies SupplierListingItem;
    });
  },

  findListingByIdForOwnership: async (listingId) => {
    const prisma = await loadPrisma();

    const row = await prisma.listing.findUnique({
      where: { id: listingId },
      select: {
        id: true,
        supplierUserId: true,
        category: true,
        listingType: true,
        title: true,
        description: true,
        stockQuantity: true,
        unit: true,
        pricePerUnit: true,
        regencyId: true,
        districtId: true,
        status: true,
        version: true,
        closedAt: true,
        createdAt: true,
        updatedAt: true,
        regency: { select: { name: true } },
        district: { select: { name: true } },
        photos: {
          orderBy: { sortOrder: "asc" },
          select: {
            id: true,
            storageKey: true,
            mimeType: true,
            sizeBytes: true,
            sortOrder: true,
          },
        },
        orders: {
          where: { status: { in: [...ACTIVE_ORDER_STATUSES] } },
          take: 1,
          select: { id: true },
        },
        freeRequests: {
          where: { status: { in: [...ACTIVE_FREE_REQUEST_STATUSES] } },
          take: 1,
          select: { id: true },
        },
      },
    });

    if (row === null) {
      return null;
    }

    const photos = row.photos.map((photo) => ({
      id: photo.id,
      storageKey: photo.storageKey,
      mimeType:
        photo.mimeType === "image/png"
          ? ("image/png" as const)
          : ("image/jpeg" as const),
      sizeBytes: photo.sizeBytes,
      sortOrder: photo.sortOrder,
      publicUrl: resolveListingPhotoUrl(photo.storageKey),
    }));

    return {
      supplierUserId: row.supplierUserId,
      listing: {
        id: row.id,
        category: row.category,
        listingType: row.listingType,
        title: row.title,
        description: row.description,
        stockQuantity: row.stockQuantity,
        unit: row.unit,
        pricePerUnit:
          row.pricePerUnit === null ? null : Number(row.pricePerUnit),
        regencyId: row.regencyId,
        regencyName: row.regency.name,
        districtId: row.districtId,
        districtName: row.district.name,
        status: row.status,
        version: row.version,
        hasActiveTransactions:
          row.orders.length > 0 || row.freeRequests.length > 0,
        thumbnailUrl: photos[0]?.publicUrl ?? null,
        closedAt: row.closedAt === null ? null : row.closedAt.toISOString(),
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
        photos,
      } satisfies SupplierListingDetail,
    } satisfies OwnedListingLookupRecord;
  },

  updateListingWithOptimisticLock: async (params) => {
    const prisma = await loadPrisma();

    return await prisma.$transaction(async (tx) => {
      const updatedCount = await tx.listing.updateMany({
        where: {
          id: params.listingId,
          supplierUserId: params.supplierUserId,
          version: params.expectedVersion,
        },
        data: {
          category: params.category,
          listingType: params.listingType,
          title: params.title,
          description: params.description,
          stockQuantity: params.stockQuantity,
          unit: params.unit,
          pricePerUnit:
            params.pricePerUnit === null ? null : BigInt(params.pricePerUnit),
          regencyId: params.regencyId,
          districtId: params.districtId,
          status: params.nextStatus,
          version: { increment: 1 },
        },
      });

      if (updatedCount.count === 0) {
        const latest = await tx.listing.findUnique({
          where: { id: params.listingId },
          select: { stockQuantity: true, version: true },
        });

        return {
          status: "stale_version",
          currentStockQuantity: latest?.stockQuantity ?? 0,
          currentVersion: latest?.version ?? params.expectedVersion,
        } satisfies UpdateListingLockResult;
      }

      await tx.listingPhoto.deleteMany({
        where: { listingId: params.listingId },
      });

      await tx.listingPhoto.createMany({
        data: params.photos.map((photo, index) => ({
          listingId: params.listingId,
          storageKey: photo.storageKey,
          mimeType: photo.mimeType,
          sizeBytes: photo.sizeBytes,
          sortOrder: index + 1,
        })),
      });

      const refreshed = await tx.listing.findUniqueOrThrow({
        where: { id: params.listingId },
        select: {
          id: true,
          category: true,
          listingType: true,
          title: true,
          description: true,
          stockQuantity: true,
          unit: true,
          pricePerUnit: true,
          regencyId: true,
          districtId: true,
          status: true,
          version: true,
          closedAt: true,
          createdAt: true,
          updatedAt: true,
          regency: { select: { name: true } },
          district: { select: { name: true } },
          photos: {
            orderBy: { sortOrder: "asc" },
            select: {
              id: true,
              storageKey: true,
              mimeType: true,
              sizeBytes: true,
              sortOrder: true,
            },
          },
          orders: {
            where: { status: { in: [...ACTIVE_ORDER_STATUSES] } },
            take: 1,
            select: { id: true },
          },
          freeRequests: {
            where: { status: { in: [...ACTIVE_FREE_REQUEST_STATUSES] } },
            take: 1,
            select: { id: true },
          },
        },
      });

      const photos = refreshed.photos.map((photo) => ({
        id: photo.id,
        storageKey: photo.storageKey,
        mimeType:
          photo.mimeType === "image/png"
            ? ("image/png" as const)
            : ("image/jpeg" as const),
        sizeBytes: photo.sizeBytes,
        sortOrder: photo.sortOrder,
        publicUrl: resolveListingPhotoUrl(photo.storageKey),
      }));

      return {
        status: "updated",
        listing: {
          id: refreshed.id,
          category: refreshed.category,
          listingType: refreshed.listingType,
          title: refreshed.title,
          description: refreshed.description,
          stockQuantity: refreshed.stockQuantity,
          unit: refreshed.unit,
          pricePerUnit:
            refreshed.pricePerUnit === null
              ? null
              : Number(refreshed.pricePerUnit),
          regencyId: refreshed.regencyId,
          regencyName: refreshed.regency.name,
          districtId: refreshed.districtId,
          districtName: refreshed.district.name,
          status: refreshed.status,
          version: refreshed.version,
          hasActiveTransactions:
            refreshed.orders.length > 0 || refreshed.freeRequests.length > 0,
          thumbnailUrl: photos[0]?.publicUrl ?? null,
          closedAt:
            refreshed.closedAt === null
              ? null
              : refreshed.closedAt.toISOString(),
          createdAt: refreshed.createdAt.toISOString(),
          updatedAt: refreshed.updatedAt.toISOString(),
          photos,
        },
      } satisfies UpdateListingLockResult;
    });
  },

  closeListingAtomically: async ({
    listingId,
    supplierUserId,
    listingTitle,
  }) => {
    const prisma = await loadPrisma();

    return await prisma.$transaction(async (tx) => {
      const now = new Date();

      const updated = await tx.listing.updateMany({
        where: {
          id: listingId,
          supplierUserId,
          status: { not: "closed" },
        },
        data: {
          status: "closed",
          closedAt: now,
          version: { increment: 1 },
        },
      });

      if (updated.count === 0) {
        return null;
      }

      const pendingRequests = await tx.freeRequest.findMany({
        where: {
          listingId,
          status: "pending",
        },
        select: {
          id: true,
          requesterUserId: true,
        },
      });

      if (pendingRequests.length > 0) {
        const pendingIds = pendingRequests.map((req) => req.id);

        await tx.freeRequest.updateMany({
          where: {
            id: { in: pendingIds },
            status: "pending",
          },
          data: {
            status: "rejected",
            rejectionReason: SYSTEM_CLOSE_REJECTION_REASON,
            decidedAt: now,
          },
        });

        await tx.freeRequestStatusHistory.createMany({
          data: pendingRequests.map((req) => ({
            freeRequestId: req.id,
            actorType: "system",
            actorUserId: null,
            fromStatus: "pending",
            toStatus: "rejected",
            systemReason: "listing_closed",
          })),
        });

        await tx.notification.createMany({
          data: pendingRequests.map((req) => ({
            recipientUserId: req.requesterUserId,
            category: "free_request_rejected",
            entityType: "free_request",
            entityId: req.id,
            dedupKey: `free_request:${req.id}:rejected_by_close`,
            title: "Permintaan Ditolak",
            body: `Permintaan Anda untuk "${listingTitle}" ditolak otomatis karena postingan ditutup oleh pemasok.`,
          })),
          skipDuplicates: true,
        });
      }

      return {
        id: listingId,
        status: "closed",
        closedAt: now.toISOString(),
        rejectedFreeRequestCount: pendingRequests.length,
      } satisfies CloseListingOutput;
    });
  },

  logSecurityEvent,
});
