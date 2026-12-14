import { z } from "zod";

import type {
  BusinessType,
  ListingCategory,
  ListingType,
} from "@/generated/prisma/enums";
import { prisma } from "@/lib/prisma";
import { buildListingPhotoUrl } from "@/lib/listings/listing-photo-url";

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

const buildPhotoUrl = (storageKey: string) =>
  buildListingPhotoUrl(storageKey);
