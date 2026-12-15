import { z } from "zod";

import type { Prisma } from "@/generated/prisma/client";
import type {
  BusinessType,
  ListingCategory,
  ListingType,
} from "@/generated/prisma/enums";
import { prisma } from "@/lib/prisma";
import { LISTING_CATEGORIES } from "@/shared/schemas/listing";

const DEFAULT_PAGE = 1;
const MAX_PAGE = 1000;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 30;
const MAX_QUERY_LENGTH = 100;
const MAX_REGION_ID_LENGTH = 16;
const MAX_SAFE_PRICE = BigInt(Number.MAX_SAFE_INTEGER);

export class PublicListingsValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PublicListingsValidationError";
  }
}

export const publicListingsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(MAX_PAGE).default(DEFAULT_PAGE),
  limit: z.coerce.number().int().min(1).max(MAX_LIMIT).default(DEFAULT_LIMIT),
  type: z.enum(["paid", "free"]).optional(),
  category: z.enum(LISTING_CATEGORIES).optional(),
  regencyId: z.string().trim().min(1).max(MAX_REGION_ID_LENGTH).optional(),
  districtId: z.string().trim().min(1).max(MAX_REGION_ID_LENGTH).optional(),
  q: z.string().trim().max(MAX_QUERY_LENGTH).optional(),
  sort: z.enum(["newest"]).default("newest"),
});

export type PublicListingsQuery = z.infer<typeof publicListingsQuerySchema>;

export interface PublicListingItem {
  id: string;
  title: string;
  category: ListingCategory;
  listingType: ListingType;
  stockQuantity: number;
  unit: string;
  pricePerUnit: number | null;
  location: {
    regencyName: string;
    districtName: string;
  };
  thumbnailUrl: string | null;
  supplier: {
    businessName: string;
    businessType: BusinessType;
    isVerified: boolean;
  };
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface PublicListingsResult {
  data: PublicListingItem[];
  meta: PaginationMeta;
}

const buildThumbnailUrl = (storageKey: string | undefined) => {
  if (storageKey === undefined || storageKey === "") {
    return null;
  }

  const baseUrl = process.env.PUBLIC_STORAGE_BASE_URL ?? "";

  if (baseUrl === "") {
    return null;
  }

  return `${baseUrl.replace(/\/$/u, "")}/${storageKey.replace(/^\//u, "")}`;
};

const toSafePriceNumber = (value: bigint | null) => {
  if (value === null) {
    return null;
  }

  if (value.toString().startsWith("-") || value > MAX_SAFE_PRICE) {
    throw new Error("pricePerUnit exceeds safe integer range");
  }

  return Number(value);
};

const validateRegionFilters = async (
  regencyId: string | undefined,
  districtId: string | undefined,
) => {
  if (regencyId !== undefined && regencyId !== "") {
    const regency = await prisma.regency.findFirst({
      where: { id: regencyId, isActive: true },
      select: { id: true },
    });

    if (regency === null) {
      throw new PublicListingsValidationError(
        "Kabupaten/kota tidak ditemukan atau tidak aktif.",
      );
    }
  }

  if (districtId !== undefined && districtId !== "") {
    const districtWhere: Prisma.DistrictWhereInput = {
      id: districtId,
      isActive: true,
    };

    if (regencyId !== undefined && regencyId !== "") {
      districtWhere.regencyId = regencyId;
    }

    const district = await prisma.district.findFirst({
      where: districtWhere,
      select: { id: true },
    });

    if (district === null) {
      throw new PublicListingsValidationError(
        "Kecamatan tidak ditemukan, tidak aktif, atau tidak sesuai dengan kabupaten/kota.",
      );
    }
  }
};

export const getPublicListings = async (query: PublicListingsQuery) => {
  const { page, limit, type, category, regencyId, districtId, q } = query;

  await validateRegionFilters(regencyId, districtId);

  const skip = (page - 1) * limit;

  const where: Prisma.ListingWhereInput = {
    status: "active",
  };

  if (type !== undefined) {
    where.listingType = type;
  }

  if (category !== undefined) {
    where.category = category;
  }

  if (regencyId !== undefined && regencyId !== "") {
    where.regencyId = regencyId;
  }

  if (districtId !== undefined && districtId !== "") {
    where.districtId = districtId;
  }

  const now = new Date();
  const andConditions: Prisma.ListingWhereInput[] = [
    {
      OR: [{ foodExpiresAt: null }, { foodExpiresAt: { gt: now } }],
    },
  ];

  const trimmedQuery = q?.trim();

  if (trimmedQuery !== undefined && trimmedQuery !== "") {
    andConditions.push({
      OR: [
        { title: { contains: trimmedQuery, mode: "insensitive" } },
        { description: { contains: trimmedQuery, mode: "insensitive" } },
      ],
    });
  }

  where.AND = andConditions;

  const [listings, total] = await Promise.all([
    prisma.listing.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip,
      take: limit,
      select: {
        id: true,
        title: true,
        category: true,
        listingType: true,
        stockQuantity: true,
        unit: true,
        pricePerUnit: true,
        regency: {
          select: { name: true },
        },
        district: {
          select: { name: true },
        },
        photos: {
          orderBy: { sortOrder: "asc" },
          take: 1,
          select: { storageKey: true },
        },
        supplier: {
          select: {
            supplierProfile: {
              select: {
                verificationStatus: true,
                activeSubmission: {
                  select: {
                    businessName: true,
                    businessType: true,
                  },
                },
              },
            },
          },
        },
      },
    }),
    prisma.listing.count({ where }),
  ]);

  const data: PublicListingItem[] = listings.map((item) => {
    const profile = item.supplier.supplierProfile;
    const activeSubmission = profile?.activeSubmission;

    return {
      id: item.id,
      title: item.title,
      category: item.category,
      listingType: item.listingType,
      stockQuantity: item.stockQuantity,
      unit: item.unit,
      pricePerUnit: toSafePriceNumber(item.pricePerUnit),
      location: {
        regencyName: item.regency.name,
        districtName: item.district.name,
      },
      thumbnailUrl: buildThumbnailUrl(item.photos[0]?.storageKey),
      supplier: {
        businessName: activeSubmission?.businessName ?? "",
        businessType: activeSubmission?.businessType ?? "lainnya",
        isVerified: profile?.verificationStatus === "verified",
      },
    };
  });

  const totalPages = total === 0 ? 0 : Math.ceil(total / limit);

  return {
    data,
    meta: {
      page,
      limit,
      total,
      totalPages,
    },
  } satisfies PublicListingsResult;
};
