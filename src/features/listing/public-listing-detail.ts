import { z } from "zod";

import type {
  BusinessType,
  ListingCategory,
  ListingType,
} from "@/generated/prisma/enums";
import { getSupabaseProjectUrl } from "@/lib/storage/supabase-storage-config";
import { findPublicListingDetailById } from "@/modules/listing/public-listing-queries";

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
  if (storageKey === "") {
    return null;
  }

  // Some existing listings store a complete external image URL instead of a
  // storage key. Preserve it (including its query string) rather than treating
  // the URL as a relative key. Next Image's remotePatterns remains the allowlist.
  if (/^[a-z][a-z\d+.-]*:/iu.test(storageKey)) {
    try {
      const url = new URL(storageKey);

      return url.protocol === "http:" || url.protocol === "https:"
        ? url.toString()
        : null;
    } catch {
      return null;
    }
  }

  const normalizedStorageKey = storageKey.replace(/^\/+/, "");
  const configuredBase = process.env.PUBLIC_STORAGE_BASE_URL?.trim();

  if (configuredBase !== undefined && configuredBase.length > 0) {
    return `${configuredBase.replace(/\/+$/u, "")}/${normalizedStorageKey}`;
  }

  const projectUrl = getSupabaseProjectUrl();

  if (projectUrl !== null) {
    return `${projectUrl}/storage/v1/object/public/public-listings/${normalizedStorageKey}`;
  }

  return `/local-storage/public-listings/${normalizedStorageKey}`;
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
  const listing = await findPublicListingDetailById(id);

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
