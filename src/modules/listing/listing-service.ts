import { randomUUID } from "node:crypto";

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
  ListingType,
} from "@/shared/schemas/listing";

const HTTP_BAD_REQUEST = 400;
const HTTP_FORBIDDEN = 403;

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

export interface ListingServiceDependencies {
  findSupplierVerification: (
    userId: string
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
  logSecurityEvent: (entry: SecurityLogEntry) => void;
}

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
  const createListing = async (
    actor: ListingActor,
    input: CreateListingInput,
    requestId: string = randomUUID()
  ) => {
    if (actor.role !== "pemasok") {
      deps.logSecurityEvent({
        component: "listing",
        actorId: actor.userId,
        event: "listing.create.forbidden_role",
        outcome: "denied",
        requestId,
        details: { role: actor.role },
      });

      throw new DomainError({
        code: "FORBIDDEN",
        httpStatus: HTTP_FORBIDDEN,
        safeMessage: "Hanya akun Pemasok yang dapat memposting barang.",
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
        event: "listing.create.supplier_unverified",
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
          "Hanya Pemasok terverifikasi yang dapat memposting barang.",
      });
    }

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
      input.districtId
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

    const pricePerUnit =
      input.listingType === "paid" ? (input.pricePerUnit ?? null) : null;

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

  return { createListing };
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

  logSecurityEvent,
});
