import type { ListingCategory, ListingType } from "@/generated/prisma/enums";
import { LISTING_CATEGORIES } from "@/shared/schemas/listing";

export interface PublicListingsFilters {
  q?: string;
  category?: ListingCategory;
  type?: ListingType;
  regencyId?: string;
  districtId?: string;
  limit: 20;
  sort: "newest";
}

export interface PublicListingsFilterInput {
  q?: string;
  category?: string;
  listingTypes?: string[];
  regencyId?: string;
  districtId?: string;
}

const isListingCategory = (value: string): value is ListingCategory =>
  LISTING_CATEGORIES.some((category) => category === value);

const isListingType = (value: string): value is ListingType =>
  value === "paid" || value === "free";

export const DEFAULT_PUBLIC_LISTINGS_FILTERS: PublicListingsFilters = {
  limit: 20,
  sort: "newest",
};

export const normalizePublicListingsFilters = (
  input: PublicListingsFilterInput,
): PublicListingsFilters => {
  const query = input.q?.trim();
  const listingTypes = input.listingTypes ?? [];
  const selectedType = listingTypes.length === 1 ? listingTypes[0] : undefined;
  const type =
    selectedType !== undefined && isListingType(selectedType)
      ? selectedType
      : undefined;

  return {
    q: query === "" ? undefined : query,
    category:
      input.category !== undefined && isListingCategory(input.category)
        ? input.category
        : undefined,
    type,
    regencyId: input.regencyId || undefined,
    districtId: input.districtId || undefined,
    limit: 20,
    sort: "newest",
  };
};

export const listingKeys = {
  all: ["listings"] as const,
  infinite: (filters: PublicListingsFilters) =>
    ["listings", "infinite", filters] as const,
  detail: (listingId: string) => ["listings", "detail", listingId] as const,
  myRequestStatus: (listingId: string) =>
    ["listings", "my-request-status", listingId] as const,
  requestContact: (requestId: string) =>
    ["free-requests", "contact", requestId] as const,
};

export const viewerKeys = {
  me: ["viewer", "me"] as const,
};

export const regionKeys = {
  all: ["regions"] as const,
};
