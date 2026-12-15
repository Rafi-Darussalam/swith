import { z } from "zod";

import type {
  BusinessType,
  ListingCategory,
  ListingType,
} from "@/generated/prisma/enums";
import { prisma } from "@/lib/prisma";

const MAX_SAFE_PRICE = BigInt(Number.MAX_SAFE_INTEGER);

export const listingIdSchema = z.uuid();

export interface PublicListingDetail {
  id: string;
  title: string;
  category: ListingCategory;
  listingType: ListingType;
  description: string;
  stockQuantity: number;
  unit: string;
  pricePerUnit: number | null;
  location: {
    regencyName: string;
    districtName: string;
  };
  photos: string[];
  supplier: {
    businessName: string;
    businessType: BusinessType;
    regencyName: string;
    districtName: string;
    isVerified: boolean;
  };
}

const buildPhotoUrl = (storageKey: string) => {
  const baseUrl = process.env.PUBLIC_STORAGE_BASE_URL ?? "";

  if (baseUrl === "" || storageKey === "") {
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

export const getPublicListingDetail = async (id: string) => {
  const now = new Date();
  const listing = await prisma.listing.findFirst({
    where: {
      id,
      status: "active",
      OR: [{ foodExpiresAt: null }, { foodExpiresAt: { gt: now } }],
    },
    select: {
      id: true,
      title: true,
      category: true,
      listingType: true,
      description: true,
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
                  regency: {
                    select: { name: true },
                  },
                  district: {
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

  if (listing === null) {
    return null;
  }

  const profile = listing.supplier.supplierProfile;
  const activeSubmission = profile?.activeSubmission;

  const photos = listing.photos
    .map((photo) => buildPhotoUrl(photo.storageKey))
    .filter((url): url is string => url !== null);

  return {
    id: listing.id,
    title: listing.title,
    category: listing.category,
    listingType: listing.listingType,
    description: listing.description,
    stockQuantity: listing.stockQuantity,
    unit: listing.unit,
    pricePerUnit: toSafePriceNumber(listing.pricePerUnit),
    location: {
      regencyName: listing.regency.name,
      districtName: listing.district.name,
    },
    photos,
    supplier: {
      businessName: activeSubmission?.businessName ?? "",
      businessType: activeSubmission?.businessType ?? "lainnya",
      regencyName: activeSubmission?.regency.name ?? "",
      districtName: activeSubmission?.district.name ?? "",
      isVerified: profile?.verificationStatus === "verified",
    },
  } satisfies PublicListingDetail;
};
