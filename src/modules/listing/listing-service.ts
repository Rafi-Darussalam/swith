import { randomUUID } from "node:crypto";

import { DomainError } from "@/lib/errors";
import { logSecurityEvent } from "@/lib/logger";
import type { SecurityLogEntry } from "@/lib/logger";
import type {
  AppUserRole,
  SupplierVerificationStatus,
} from "@/shared/schemas/auth.schema";
import { FOOD_EXPIRES_MIN_LEAD_MS } from "@/shared/schemas/listing";
import type {
  CreateListingInput,
  FoodHalalStatus,
  FoodPackagingCondition,
  FoodStorageCondition,
  FoodUsage,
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
const SYSTEM_EXPIRED_REJECTION_REASON =
  "Postingan ditutup otomatis karena melewati batas waktu layak.";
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

export interface ListingFoodFields {
  foodUsage: FoodUsage | null;
  foodExpiresAt: string | null;
  foodStorageCondition: FoodStorageCondition | null;
  foodPackagingCondition: FoodPackagingCondition | null;
  foodHalalStatus: FoodHalalStatus | null;
  foodPickupWindow: string | null;
  foodSafetyConfirmedAt: string | null;
}

export interface NormalizedListingFoodInput {
  foodUsage: FoodUsage | null;
  foodExpiresAt: Date | null;
  foodStorageCondition: FoodStorageCondition | null;
  foodPackagingCondition: FoodPackagingCondition | null;
  foodHalalStatus: FoodHalalStatus | null;
  foodPickupWindow: string | null;
  foodSafetyConfirmedAt: Date | null;
}

export interface CreateListingOutput extends ListingFoodFields {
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

export interface SupplierListingItem extends ListingFoodFields {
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

export interface CloseExpiredFoodListingsOutput {
  closedListingIds: string[];
  closedCount: number;
  rejectedFreeRequestCount: number;
}

export interface ListingServiceDependencies {
  findSupplierVerification: (
    userId: string,
  ) => Promise<SupplierVerificationRecord | null>;
  isValidRegion: (regencyId: string, districtId: string) => Promise<boolean>;
  insertListing: (
    params: {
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
    } & NormalizedListingFoodInput,
  ) => Promise<CreateListingOutput>;
  findListingsBySupplier: (
    supplierUserId: string,
  ) => Promise<SupplierListingItem[]>;
  findListingByIdForOwnership: (
    listingId: string,
  ) => Promise<OwnedListingLookupRecord | null>;
  updateListingWithOptimisticLock: (
    params: {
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
    } & NormalizedListingFoodInput,
  ) => Promise<UpdateListingLockResult>;
  closeListingAtomically: (params: {
    listingId: string;
    supplierUserId: string;
    listingTitle: string;
  }) => Promise<CloseListingOutput | null>;
  closeExpiredFoodListingsAtomically: (params: {
    now: Date;
  }) => Promise<CloseExpiredFoodListingsOutput>;
  logSecurityEvent: (entry: SecurityLogEntry) => void;
}

export const assertListingAcceptsTransactions = (
  listing: {
    status: ListingStatus;
    stockQuantity: number;
    foodExpiresAt?: string | Date | null;
  },
  now: Date = new Date(),
) => {
  if (listing.status === "closed") {
    throw new DomainError({
      code: "INVALID_STATE_TRANSITION",
      httpStatus: HTTP_CONFLICT,
      safeMessage:
        "Postingan sudah ditutup dan tidak menerima pesanan atau permintaan baru.",
    });
  }

  if (listing.foodExpiresAt !== null && listing.foodExpiresAt !== undefined) {
    const expiresAtMs =
      listing.foodExpiresAt instanceof Date
        ? listing.foodExpiresAt.getTime()
        : Date.parse(listing.foodExpiresAt);

    if (!Number.isNaN(expiresAtMs) && expiresAtMs <= now.getTime()) {
      throw new DomainError({
        code: "INVALID_STATE_TRANSITION",
        httpStatus: HTTP_CONFLICT,
        safeMessage:
          "Postingan bahan makanan sudah melewati batas waktu layak dan tidak menerima pesanan atau permintaan baru.",
      });
    }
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

const EMPTY_FOOD_INPUT: NormalizedListingFoodInput = {
  foodUsage: null,
  foodExpiresAt: null,
  foodStorageCondition: null,
  foodPackagingCondition: null,
  foodHalalStatus: null,
  foodPickupWindow: null,
  foodSafetyConfirmedAt: null,
};

const toIsoOrNull = (value: Date | null) =>
  value === null ? null : value.toISOString();

const mapRowFoodFields = (row: {
  foodUsage: FoodUsage | null;
  foodExpiresAt: Date | null;
  foodStorageCondition: FoodStorageCondition | null;
  foodPackagingCondition: FoodPackagingCondition | null;
  foodHalalStatus: FoodHalalStatus | null;
  foodPickupWindow: string | null;
  foodSafetyConfirmedAt: Date | null;
}): ListingFoodFields => ({
  foodUsage: row.foodUsage,
  foodExpiresAt: toIsoOrNull(row.foodExpiresAt),
  foodStorageCondition: row.foodStorageCondition,
  foodPackagingCondition: row.foodPackagingCondition,
  foodHalalStatus: row.foodHalalStatus,
  foodPickupWindow: row.foodPickupWindow,
  foodSafetyConfirmedAt: toIsoOrNull(row.foodSafetyConfirmedAt),
});

interface FoodPayloadCandidate {
  category: ListingCategory;
  foodUsage?: FoodUsage | null;
  foodExpiresAt?: string | null;
  foodStorageCondition?: FoodStorageCondition | null;
  foodPackagingCondition?: FoodPackagingCondition | null;
  foodHalalStatus?: FoodHalalStatus | null;
  foodPickupWindow?: string | null;
  foodSafetyConfirmed?: boolean | null;
}

const hasAnyFoodFieldProvided = (input: FoodPayloadCandidate) =>
  input.foodUsage != null ||
  input.foodExpiresAt != null ||
  input.foodStorageCondition != null ||
  input.foodPackagingCondition != null ||
  input.foodHalalStatus != null ||
  input.foodPickupWindow != null ||
  input.foodSafetyConfirmed === true;

const normalizeFoodPayload = (
  input: FoodPayloadCandidate,
  existingSafetyConfirmedAt: string | null = null,
): NormalizedListingFoodInput => {
  if (input.category !== "bahan_sisa_makanan") {
    if (hasAnyFoodFieldProvided(input)) {
      throw new DomainError({
        code: "VALIDATION_ERROR",
        httpStatus: HTTP_BAD_REQUEST,
        safeMessage:
          "Informasi khusus makanan hanya diperbolehkan untuk kategori Bahan Sisa Makanan / Berlebih.",
      });
    }

    return { ...EMPTY_FOOD_INPUT };
  }

  const fieldErrors: Record<string, string[]> = {};
  const now = new Date();
  let parsedExpiresAt: Date | null = null;

  if (input.foodUsage == null) {
    fieldErrors.foodUsage = ["Peruntukan bahan sisa makanan wajib dipilih."];
  }

  if (input.foodExpiresAt == null) {
    fieldErrors.foodExpiresAt = ["Batas waktu layak wajib diisi."];
  } else {
    const expiresAtMs = Date.parse(input.foodExpiresAt);

    if (
      Number.isNaN(expiresAtMs) ||
      expiresAtMs < now.getTime() + FOOD_EXPIRES_MIN_LEAD_MS
    ) {
      fieldErrors.foodExpiresAt = [
        "Batas waktu layak minimal 1 jam dari waktu sekarang.",
      ];
    } else {
      parsedExpiresAt = new Date(expiresAtMs);
    }
  }

  if (input.foodStorageCondition == null) {
    fieldErrors.foodStorageCondition = [
      "Kondisi penyimpanan makanan wajib dipilih.",
    ];
  }

  if (input.foodPackagingCondition == null) {
    fieldErrors.foodPackagingCondition = [
      "Kondisi kemasan makanan wajib dipilih.",
    ];
  }

  if (input.foodHalalStatus == null) {
    fieldErrors.foodHalalStatus = ["Status halal makanan wajib dipilih."];
  }

  const trimmedPickupWindow = input.foodPickupWindow?.trim() ?? "";

  if (trimmedPickupWindow.length === 0) {
    fieldErrors.foodPickupWindow = [
      "Jadwal atau batas pengambilan wajib diisi.",
    ];
  }

  if (
    input.foodUsage === "konsumsi_manusia" &&
    input.foodSafetyConfirmed !== true
  ) {
    fieldErrors.foodSafetyConfirmed = [
      "Deklarasi kelayakan dan higienitas wajib dicentang untuk makanan layak konsumsi manusia.",
    ];
  }

  if (Object.keys(fieldErrors).length > 0) {
    throw new DomainError({
      code: "VALIDATION_ERROR",
      httpStatus: HTTP_BAD_REQUEST,
      safeMessage:
        "Data khusus bahan sisa makanan belum lengkap atau tidak valid.",
      fieldErrors,
    });
  }

  let foodSafetyConfirmedAt: Date | null = null;

  if (input.foodUsage === "konsumsi_manusia") {
    foodSafetyConfirmedAt =
      existingSafetyConfirmedAt === null
        ? now
        : new Date(existingSafetyConfirmedAt);
  }

  return {
    foodUsage: input.foodUsage ?? null,
    foodExpiresAt: parsedExpiresAt,
    foodStorageCondition: input.foodStorageCondition ?? null,
    foodPackagingCondition: input.foodPackagingCondition ?? null,
    foodHalalStatus: input.foodHalalStatus ?? null,
    foodPickupWindow: trimmedPickupWindow,
    foodSafetyConfirmedAt,
  };
};

const areTimestampsEqual = (
  left: string | null | undefined,
  right: string | null | undefined,
) => {
  if ((left ?? null) === null && (right ?? null) === null) {
    return true;
  }

  if (left == null || right == null) {
    return false;
  }

  return Date.parse(left) === Date.parse(right);
};

const hasLockedFoodFieldChanged = (
  input: UpdateListingInput,
  existing: SupplierListingDetail,
) => {
  const isFoodCategorySwitched =
    (existing.category === "bahan_sisa_makanan") !==
    (input.category === "bahan_sisa_makanan");

  if (isFoodCategorySwitched) {
    return true;
  }

  if (existing.category !== "bahan_sisa_makanan") {
    return false;
  }

  return (
    (input.foodUsage ?? null) !== existing.foodUsage ||
    !areTimestampsEqual(input.foodExpiresAt, existing.foodExpiresAt) ||
    (input.foodStorageCondition ?? null) !== existing.foodStorageCondition ||
    (input.foodPackagingCondition ?? null) !==
      existing.foodPackagingCondition ||
    (input.foodHalalStatus ?? null) !== existing.foodHalalStatus ||
    (input.foodPickupWindow?.trim() ?? null) !== existing.foodPickupWindow
  );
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

  const validateListingPayload = async (
    input: {
      category: ListingCategory;
      listingType: ListingType;
      pricePerUnit?: number | null;
      photos: ListingPhotoInput[];
      regencyId: string;
      districtId: string;
    } & FoodPayloadCandidate,
    existingSafetyConfirmedAt: string | null = null,
  ) => {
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

    const food = normalizeFoodPayload(input, existingSafetyConfirmedAt);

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

    return {
      pricePerUnit:
        input.listingType === "paid" ? (input.pricePerUnit ?? null) : null,
      food,
    };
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

    const { pricePerUnit, food } = await validateListingPayload(input);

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
      ...food,
    });

    deps.logSecurityEvent({
      component: "listing",
      actorId: actor.userId,
      event: "listing.create.succeeded",
      outcome: "success",
      requestId,
      details: {
        listingId: created.id,
        category: created.category,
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
      input.unit !== existing.unit ||
      hasLockedFoodFieldChanged(input, existing);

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
          "Jenis penawaran, satuan, dan informasi kondisi makanan tidak dapat diubah selama ada pesanan atau permintaan aktif.",
      });
    }

    const { pricePerUnit, food } = await validateListingPayload(
      input,
      existing.foodSafetyConfirmedAt,
    );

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
      ...food,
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

  const closeExpiredFoodListings = async (
    now: Date = new Date(),
    requestId: string = randomUUID(),
  ) => {
    const result = await deps.closeExpiredFoodListingsAtomically({ now });

    if (result.closedCount > 0) {
      deps.logSecurityEvent({
        component: "listing",
        actorId: "system",
        event: "listing.expire_food.succeeded",
        outcome: "success",
        requestId,
        details: {
          closedCount: result.closedCount,
          rejectedFreeRequestCount: result.rejectedFreeRequestCount,
        },
      });
    }

    return result;
  };

  return {
    createListing,
    listSupplierListings,
    getSupplierListingById,
    updateListing,
    closeListing,
    closeExpiredFoodListings,
  };
};

const loadPrisma = async () => {
  const { prisma } = await import("@/lib/prisma");

  return prisma;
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
        foodUsage: params.foodUsage,
        foodExpiresAt: params.foodExpiresAt,
        foodStorageCondition: params.foodStorageCondition,
        foodPackagingCondition: params.foodPackagingCondition,
        foodHalalStatus: params.foodHalalStatus,
        foodPickupWindow: params.foodPickupWindow,
        foodSafetyConfirmedAt: params.foodSafetyConfirmedAt,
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
      ...mapRowFoodFields(created),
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
        foodUsage: true,
        foodExpiresAt: true,
        foodStorageCondition: true,
        foodPackagingCondition: true,
        foodHalalStatus: true,
        foodPickupWindow: true,
        foodSafetyConfirmedAt: true,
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
        ...mapRowFoodFields(row),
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
        foodUsage: true,
        foodExpiresAt: true,
        foodStorageCondition: true,
        foodPackagingCondition: true,
        foodHalalStatus: true,
        foodPickupWindow: true,
        foodSafetyConfirmedAt: true,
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
        ...mapRowFoodFields(row),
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
          foodUsage: params.foodUsage,
          foodExpiresAt: params.foodExpiresAt,
          foodStorageCondition: params.foodStorageCondition,
          foodPackagingCondition: params.foodPackagingCondition,
          foodHalalStatus: params.foodHalalStatus,
          foodPickupWindow: params.foodPickupWindow,
          foodSafetyConfirmedAt: params.foodSafetyConfirmedAt,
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
          foodUsage: true,
          foodExpiresAt: true,
          foodStorageCondition: true,
          foodPackagingCondition: true,
          foodHalalStatus: true,
          foodPickupWindow: true,
          foodSafetyConfirmedAt: true,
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
          ...mapRowFoodFields(refreshed),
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

  closeExpiredFoodListingsAtomically: async ({ now }) => {
    const prisma = await loadPrisma();

    return await prisma.$transaction(async (tx) => {
      const expiredListings = await tx.listing.findMany({
        where: {
          category: "bahan_sisa_makanan",
          status: { not: "closed" },
          foodExpiresAt: { lte: now },
        },
        select: {
          id: true,
          title: true,
        },
      });

      if (expiredListings.length === 0) {
        return {
          closedListingIds: [],
          closedCount: 0,
          rejectedFreeRequestCount: 0,
        } satisfies CloseExpiredFoodListingsOutput;
      }

      const expiredIds = expiredListings.map((item) => item.id);
      const titleByListingId = new Map(
        expiredListings.map((item) => [item.id, item.title]),
      );

      await tx.listing.updateMany({
        where: {
          id: { in: expiredIds },
          status: { not: "closed" },
        },
        data: {
          status: "closed",
          closedAt: now,
          version: { increment: 1 },
        },
      });

      const pendingRequests = await tx.freeRequest.findMany({
        where: {
          listingId: { in: expiredIds },
          status: "pending",
        },
        select: {
          id: true,
          listingId: true,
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
            rejectionReason: SYSTEM_EXPIRED_REJECTION_REASON,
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
            systemReason: "listing_expired",
          })),
        });

        await tx.notification.createMany({
          data: pendingRequests.map((req) => ({
            recipientUserId: req.requesterUserId,
            category: "free_request_rejected",
            entityType: "free_request",
            entityId: req.id,
            dedupKey: `free_request:${req.id}:rejected_by_expiry`,
            title: "Permintaan Ditolak",
            body: `Permintaan Anda untuk "${titleByListingId.get(req.listingId) ?? "postingan"}" ditolak otomatis karena bahan makanan melewati batas waktu layak.`,
          })),
          skipDuplicates: true,
        });
      }

      return {
        closedListingIds: expiredIds,
        closedCount: expiredIds.length,
        rejectedFreeRequestCount: pendingRequests.length,
      } satisfies CloseExpiredFoodListingsOutput;
    });
  },

  logSecurityEvent,
});
