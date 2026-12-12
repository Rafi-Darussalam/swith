import { z } from "zod";

import type {
  ListingCategory,
  ListingStatus,
  ListingType,
} from "@/generated/prisma/enums";
import type {
  CreateListingInput,
  ListingPhotoInput,
  UpdateListingInput,
} from "@/features/listing/schemas";
import { STORAGE_BUCKETS } from "@/lib/constants";
import { DomainError } from "@/lib/errors";
import { logInfo, logWarn } from "@/lib/logger";
import { prisma } from "@/lib/prisma";
import { buildPublicListingPhotoUrl, deleteFromStorage } from "@/lib/storage";

const uuidSchema = z.uuid();

// SR-060 / Access Control Matrix: only DB-verified suppliers may manage or read supplier listings.
const assertVerifiedSupplier = async (
  supplierUserId: string
): Promise<void> => {
  const supplierProfile = await prisma.supplierProfile.findUnique({
    where: { userId: supplierUserId },
    select: { verificationStatus: true },
  });

  if (supplierProfile?.verificationStatus !== "verified") {
    logWarn("security.supplier_unverified_listing_access", {
      userId: supplierUserId,
      verificationStatus: supplierProfile?.verificationStatus ?? "missing",
    });
    throw new DomainError({
      code: "SUPPLIER_UNVERIFIED",
      httpStatus: 403,
      safeMessage:
        "Akun pemasok Anda harus terverifikasi sebelum dapat mengelola postingan barang.",
    });
  }
};

const assertValidRegion = async (
  regencyId: string,
  districtId: string
): Promise<void> => {
  const district = await prisma.district.findFirst({
    where: {
      id: districtId,
      regencyId,
      isActive: true,
      regency: { isActive: true },
    },
    select: { id: true },
  });

  if (!district) {
    throw new DomainError({
      code: "VALIDATION_ERROR",
      httpStatus: 400,
      safeMessage: "Wilayah kota/kabupaten dan kecamatan tidak valid.",
      fieldErrors: {
        districtId: ["Kecamatan tidak sesuai dengan kota/kabupaten yang dipilih"],
      },
    });
  }
};

// Verify uploaded listing photo keys belong to the authenticated supplier namespace without extra DB table.
const assertPhotoKeysOwnedBySupplier = (
  supplierUserId: string,
  photos: readonly ListingPhotoInput[]
): void => {
  const expectedPrefix = `listings/${supplierUserId}/`;
  for (const photo of photos) {
    if (
      !photo.storageKey.startsWith(expectedPrefix) ||
      photo.storageKey.includes("..")
    ) {
      throw new DomainError({
        code: "VALIDATION_ERROR",
        httpStatus: 400,
        safeMessage: "Foto barang tidak valid atau bukan milik akun Anda.",
        fieldErrors: {
          photos: ["Gunakan foto yang diunggah melalui akun Anda sendiri"],
        },
      });
    }
  }
};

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
  closedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  pendingFreeRequestCount: number;
  photos: {
    id: string;
    storageKey: string;
    publicUrl: string;
    mimeType: string;
    sizeBytes: number;
    sortOrder: number;
  }[];
}

export interface CreateListingOutput {
  id: string;
  status: ListingStatus;
  version: number;
}

export interface UpdateListingOutput {
  id: string;
  status: ListingStatus;
  stockQuantity: number;
  version: number;
}

export interface CloseListingOutput {
  id: string;
  status: "closed";
  closedAt: string;
  rejectedPendingRequestCount: number;
}

// US-201: create listing for a DB-verified supplier.
export const createListing = async (
  supplierUserId: string,
  input: CreateListingInput
): Promise<CreateListingOutput> => {
  await assertVerifiedSupplier(supplierUserId);
  await assertValidRegion(input.regencyId, input.districtId);
  assertPhotoKeysOwnedBySupplier(supplierUserId, input.photos);

  const created = await prisma.listing.create({
    data: {
      supplierUserId,
      category: input.category,
      listingType: input.listingType,
      title: input.title,
      description: input.description,
      stockQuantity: input.stockQuantity,
      unit: input.unit,
      pricePerUnit:
        input.listingType === "paid" && input.pricePerUnit != null
          ? BigInt(input.pricePerUnit)
          : null,
      regencyId: input.regencyId,
      districtId: input.districtId,
      status: "active",
      version: 1,
      photos: {
        create: input.photos.map((photo, index) => ({
          storageKey: photo.storageKey,
          mimeType: photo.mimeType,
          sizeBytes: photo.sizeBytes,
          sortOrder: index,
        })),
      },
    },
    select: {
      id: true,
      status: true,
      version: true,
    },
  });

  logInfo("listing.created", {
    supplierUserId,
    listingId: created.id,
    listingType: input.listingType,
  });

  return created;
};

// US-202: list only the authenticated verified supplier's own listings.
export const listSupplierListings = async (
  supplierUserId: string
): Promise<SupplierListingItem[]> => {
  await assertVerifiedSupplier(supplierUserId);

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
      regency: { select: { name: true } },
      districtId: true,
      district: { select: { name: true } },
      status: true,
      version: true,
      closedAt: true,
      createdAt: true,
      updatedAt: true,
      _count: {
        select: {
          freeRequests: { where: { status: "pending" } },
        },
      },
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

  return rows.map((row) => ({
    id: row.id,
    category: row.category,
    listingType: row.listingType,
    title: row.title,
    description: row.description,
    stockQuantity: row.stockQuantity,
    unit: row.unit,
    pricePerUnit: row.pricePerUnit === null ? null : Number(row.pricePerUnit),
    regencyId: row.regencyId,
    regencyName: row.regency.name,
    districtId: row.districtId,
    districtName: row.district.name,
    status: row.status,
    version: row.version,
    closedAt: row.closedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    pendingFreeRequestCount: row._count.freeRequests,
    photos: row.photos.map((photo) => ({
      ...photo,
      publicUrl: buildPublicListingPhotoUrl(photo.storageKey),
    })),
  }));
};

// US-202 / SR-060: enforce verified supplier & ownership with identical 404 for missing or foreign listings.
export const getSupplierListingById = async (
  supplierUserId: string,
  listingId: string
): Promise<SupplierListingItem> => {
  await assertVerifiedSupplier(supplierUserId);

  if (!uuidSchema.safeParse(listingId).success) {
    throw new DomainError({
      code: "NOT_FOUND",
      httpStatus: 404,
      safeMessage: "Postingan barang tidak ditemukan.",
    });
  }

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
      regency: { select: { name: true } },
      districtId: true,
      district: { select: { name: true } },
      status: true,
      version: true,
      closedAt: true,
      createdAt: true,
      updatedAt: true,
      _count: {
        select: {
          freeRequests: { where: { status: "pending" } },
        },
      },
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

  if (!row || row.supplierUserId !== supplierUserId) {
    if (row) {
      logWarn("security.unauthorized_listing_read", {
        userId: supplierUserId,
        listingId,
      });
    }
    throw new DomainError({
      code: "NOT_FOUND",
      httpStatus: 404,
      safeMessage: "Postingan barang tidak ditemukan.",
    });
  }

  return {
    id: row.id,
    category: row.category,
    listingType: row.listingType,
    title: row.title,
    description: row.description,
    stockQuantity: row.stockQuantity,
    unit: row.unit,
    pricePerUnit: row.pricePerUnit === null ? null : Number(row.pricePerUnit),
    regencyId: row.regencyId,
    regencyName: row.regency.name,
    districtId: row.districtId,
    districtName: row.district.name,
    status: row.status,
    version: row.version,
    closedAt: row.closedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    pendingFreeRequestCount: row._count.freeRequests,
    photos: row.photos.map((photo) => ({
      ...photo,
      publicUrl: buildPublicListingPhotoUrl(photo.storageKey),
    })),
  };
};

// US-203: update listing with ownership check, active transaction field locks, optimistic stock locking, and photo cleanup.
export const updateListing = async (
  supplierUserId: string,
  input: UpdateListingInput
): Promise<UpdateListingOutput> => {
  if (input.regencyId !== undefined && input.districtId !== undefined) {
    await assertValidRegion(input.regencyId, input.districtId);
  }

  if (input.photos !== undefined) {
    assertPhotoKeysOwnedBySupplier(supplierUserId, input.photos);
  }

  const { updated, removedPhotoKeys } = await prisma.$transaction(
    async (tx) => {
      await tx.$queryRaw`
        SELECT "id" FROM "listings" WHERE "id" = ${input.listingId}::uuid FOR UPDATE
      `;

      const existing = await tx.listing.findUnique({
        where: { id: input.listingId },
        select: {
          id: true,
          supplierUserId: true,
          listingType: true,
          unit: true,
          pricePerUnit: true,
          stockQuantity: true,
          status: true,
          version: true,
          photos: { select: { storageKey: true } },
        },
      });

      if (!existing || existing.supplierUserId !== supplierUserId) {
        if (existing) {
          logWarn("security.unauthorized_listing_update", {
            userId: supplierUserId,
            listingId: input.listingId,
          });
        }
        throw new DomainError({
          code: "NOT_FOUND",
          httpStatus: 404,
          safeMessage: "Postingan barang tidak ditemukan.",
        });
      }

      if (existing.status === "closed") {
        logWarn("security.listing_invalid_transition", {
          userId: supplierUserId,
          listingId: existing.id,
          action: "update",
          currentStatus: existing.status,
        });
        throw new DomainError({
          code: "INVALID_STATE_TRANSITION",
          httpStatus: 409,
          safeMessage: "Postingan yang sudah ditutup tidak dapat diubah.",
        });
      }

      const nextListingType = input.listingType ?? existing.listingType;
      const nextUnit = input.unit ?? existing.unit;

      // SR-057 / ADR-006: lock listingType and unit while active free requests or paid orders exist.
      const isChangingLockedField =
        nextListingType !== existing.listingType || nextUnit !== existing.unit;

      if (isChangingLockedField) {
        const [activeFreeRequestCount, activeOrderCount] = await Promise.all([
          tx.freeRequest.count({
            where: {
              listingId: existing.id,
              status: { in: ["pending", "approved"] },
            },
          }),
          tx.order.count({
            where: {
              listingId: existing.id,
              status: { in: ["pending_payment", "paid", "disputed"] },
            },
          }),
        ]);

        if (activeFreeRequestCount > 0 || activeOrderCount > 0) {
          logWarn("security.listing_field_locked", {
            userId: supplierUserId,
            listingId: existing.id,
          });
          throw new DomainError({
            code: "FIELD_LOCKED",
            httpStatus: 422,
            safeMessage:
              "Jenis transaksi dan satuan tidak dapat diubah selama masih ada pesanan atau permintaan aktif.",
          });
        }
      }

      // SR-047: optimistic locking when updating stockQuantity.
      if (
        input.stockQuantity !== undefined &&
        input.version !== existing.version
      ) {
        logWarn("security.listing_stale_version", {
          userId: supplierUserId,
          listingId: existing.id,
          expectedVersion: input.version,
          currentVersion: existing.version,
        });
        throw new DomainError({
          code: "STALE_VERSION",
          httpStatus: 409,
          safeMessage:
            "Stok barang telah berubah sejak formulir dimuat. Muat ulang halaman untuk melihat stok terbaru.",
          details: {
            currentStock: existing.stockQuantity,
            currentVersion: existing.version,
          },
        });
      }

      // Validate price consistency with effective listingType (SR-058).
      let nextPricePerUnit: bigint | null;
      if (nextListingType === "free") {
        if (input.pricePerUnit !== undefined && input.pricePerUnit !== null) {
          throw new DomainError({
            code: "VALIDATION_ERROR",
            httpStatus: 400,
            safeMessage: "Barang gratis tidak boleh memiliki harga per satuan.",
            fieldErrors: {
              pricePerUnit: [
                "Barang gratis tidak boleh memiliki harga per satuan",
              ],
            },
          });
        }
        nextPricePerUnit = null;
      } else {
        let resolvedPrice: bigint | null = existing.pricePerUnit;
        if (input.pricePerUnit === null) {
          resolvedPrice = null;
        } else if (input.pricePerUnit !== undefined) {
          resolvedPrice = BigInt(input.pricePerUnit);
        }

        if (resolvedPrice === null || resolvedPrice <= BigInt(0)) {
          throw new DomainError({
            code: "VALIDATION_ERROR",
            httpStatus: 400,
            safeMessage: "Harga per satuan wajib diisi untuk barang berbayar.",
            fieldErrors: {
              pricePerUnit: [
                "Harga per satuan wajib diisi untuk barang berbayar",
              ],
            },
          });
        }
        nextPricePerUnit = resolvedPrice;
      }

      // SR-061: keep listing status synchronized with stock (active <-> out_of_stock).
      const nextStock = input.stockQuantity ?? existing.stockQuantity;
      let nextStatus: ListingStatus = existing.status;
      if (nextStock === 0) {
        nextStatus = "out_of_stock";
      } else if (existing.status === "out_of_stock" && nextStock > 0) {
        nextStatus = "active";
      }

      const oldKeys = existing.photos.map((photo) => photo.storageKey);
      let removedKeys: string[] = [];

      if (input.photos !== undefined) {
        const nextKeySet = new Set(
          input.photos.map((photo) => photo.storageKey)
        );
        removedKeys = oldKeys.filter((key) => !nextKeySet.has(key));

        await tx.listingPhoto.deleteMany({
          where: { listingId: existing.id },
        });
        await tx.listingPhoto.createMany({
          data: input.photos.map((photo, index) => ({
            listingId: existing.id,
            storageKey: photo.storageKey,
            mimeType: photo.mimeType,
            sizeBytes: photo.sizeBytes,
            sortOrder: index,
          })),
        });
      }

      const saved = await tx.listing.update({
        where: { id: existing.id },
        data: {
          ...(input.category === undefined ? {} : { category: input.category }),
          listingType: nextListingType,
          ...(input.title === undefined ? {} : { title: input.title }),
          ...(input.description === undefined
            ? {}
            : { description: input.description }),
          stockQuantity: nextStock,
          unit: nextUnit,
          pricePerUnit: nextPricePerUnit,
          ...(input.regencyId === undefined
            ? {}
            : { regencyId: input.regencyId }),
          ...(input.districtId === undefined
            ? {}
            : { districtId: input.districtId }),
          status: nextStatus,
          version: { increment: 1 },
        },
        select: {
          id: true,
          status: true,
          stockQuantity: true,
          version: true,
        },
      });

      return { updated: saved, removedPhotoKeys: removedKeys };
    }
  );

  // ADR-005: remove replaced listing photos from public bucket after DB commit.
  if (removedPhotoKeys.length > 0) {
    await deleteFromStorage(
      STORAGE_BUCKETS.listingPhotos,
      removedPhotoKeys
    ).catch((error: unknown) => {
      logWarn("listing.old_photo_cleanup_failed", {
        listingId: updated.id,
        count: removedPhotoKeys.length,
        errMessage: error instanceof Error ? error.message : String(error),
      });
    });
  }

  return updated;
};

// US-204 / SR-046 / SR-061: atomically close listing and reject all pending free requests.
export const closeListing = async (
  supplierUserId: string,
  listingId: string
): Promise<CloseListingOutput> => {
  const result = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT "id" FROM "listings" WHERE "id" = ${listingId}::uuid FOR UPDATE
    `;

    const existing = await tx.listing.findUnique({
      where: { id: listingId },
      select: {
        id: true,
        supplierUserId: true,
        status: true,
      },
    });

    if (!existing || existing.supplierUserId !== supplierUserId) {
      if (existing) {
        logWarn("security.unauthorized_listing_close", {
          userId: supplierUserId,
          listingId,
        });
      }
      throw new DomainError({
        code: "NOT_FOUND",
        httpStatus: 404,
        safeMessage: "Postingan barang tidak ditemukan.",
      });
    }

    if (existing.status === "closed") {
      logWarn("security.listing_invalid_transition", {
        userId: supplierUserId,
        listingId: existing.id,
        action: "close",
        currentStatus: existing.status,
      });
      throw new DomainError({
        code: "INVALID_STATE_TRANSITION",
        httpStatus: 409,
        safeMessage: "Postingan sudah berstatus ditutup.",
      });
    }

    const now = new Date();

    await tx.listing.update({
      where: { id: existing.id },
      data: {
        status: "closed",
        closedAt: now,
        version: { increment: 1 },
      },
    });

    const pendingRequests = await tx.freeRequest.findMany({
      where: {
        listingId: existing.id,
        status: "pending",
      },
      select: {
        id: true,
        requesterUserId: true,
        listingTitleSnapshot: true,
      },
    });

    if (pendingRequests.length > 0) {
      const pendingIds = pendingRequests.map((req) => req.id);

      await tx.freeRequest.updateMany({
        where: { id: { in: pendingIds }, status: "pending" },
        data: {
          status: "rejected",
          decidedAt: now,
          rejectionReason: "Postingan ditutup oleh pemasok.",
        },
      });

      await tx.freeRequestStatusHistory.createMany({
        data: pendingIds.map((freeRequestId) => ({
          freeRequestId,
          actorType: "system",
          actorUserId: null,
          fromStatus: "pending",
          toStatus: "rejected",
          systemReason: "listing_closed",
        })),
      });

      // 003-data-integrity-and-constraints.md §3 / SR-051: atomic in-app notification without WhatsApp.
      await tx.notification.createMany({
        data: pendingRequests.map((req) => ({
          recipientUserId: req.requesterUserId,
          category: "free_request_rejected",
          entityType: "free_request",
          entityId: req.id,
          dedupKey: `free_request:${req.id}:rejected:requester`,
          title: "Permintaan Barang Ditolak",
          body: `Permintaan Anda untuk "${req.listingTitleSnapshot}" ditolak karena postingan telah ditutup oleh pemasok.`,
        })),
        skipDuplicates: true,
      });
    }

    return {
      id: existing.id,
      status: "closed",
      closedAt: now.toISOString(),
      rejectedPendingRequestCount: pendingRequests.length,
    } satisfies CloseListingOutput;
  });

  logInfo("listing.closed", {
    supplierUserId,
    listingId: result.id,
    rejectedPendingRequestCount: result.rejectedPendingRequestCount,
  });

  return result;
};
