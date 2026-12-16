import { z } from "zod";

import type {
  ExploreListingCategory,
  ExploreListingItem,
} from "@/features/explore/dummy-listings";
import type { ListingCategory, ListingType } from "@/generated/prisma/enums";

export type TypeFilterValue = "all" | ListingType;
export type CategoryFilterValue = "all" | ListingCategory;

export const ALL_VALUE = "all";
export const PAGE_LIMIT = 20;

export const publicListingsResponseSchema = z.object({
  data: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      category: z.enum([
        "bahan_sisa_produksi",
        "barang_berlebih",
        "barang_bekas_layak_pakai",
      ]),
      listingType: z.enum(["paid", "free"]),
      stockQuantity: z.number(),
      unit: z.string(),
      pricePerUnit: z.number().nullable(),
      location: z.object({
        regencyName: z.string(),
        districtName: z.string(),
      }),
      thumbnailUrl: z.string().nullable(),
      supplier: z.object({
        businessName: z.string(),
        businessType: z.enum(["pabrik", "toko", "bengkel", "lainnya"]),
        isVerified: z.boolean(),
      }),
    }),
  ),
  meta: z.object({
    page: z.number(),
    limit: z.number(),
    total: z.number(),
    totalPages: z.number(),
  }),
});

export const buildPaginationItems = (
  currentPage: number,
  totalPages: number,
) => {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }

  const pages: (number | "ellipsis")[] = [1];

  if (currentPage > 3) {
    pages.push("ellipsis");
  }

  const start = Math.max(2, currentPage - 1);
  const end = Math.min(totalPages - 1, currentPage + 1);

  for (let current = start; current <= end; current += 1) {
    pages.push(current);
  }

  if (currentPage < totalPages - 2) {
    pages.push("ellipsis");
  }

  pages.push(totalPages);

  return pages;
};

const normalizeName = (value: string) => value.trim().toLowerCase();

export const filterDummyListings = (
  items: ExploreListingItem[],
  query: string,
  typeFilter: TypeFilterValue,
  categoryFilter: "all" | ExploreListingCategory,
  selectedRegencyName: string | null,
  selectedDistrictName: string | null,
) => {
  const normalizedQuery = query.trim().toLowerCase();
  const matched: ExploreListingItem[] = [];

  for (const item of items) {
    if (typeFilter !== ALL_VALUE && item.listingType !== typeFilter) {
      continue;
    }

    if (categoryFilter !== ALL_VALUE && item.category !== categoryFilter) {
      continue;
    }

    if (
      selectedRegencyName !== null &&
      normalizeName(item.location.regencyName) !==
        normalizeName(selectedRegencyName)
    ) {
      continue;
    }

    if (
      selectedDistrictName !== null &&
      normalizeName(item.location.districtName) !==
        normalizeName(selectedDistrictName)
    ) {
      continue;
    }

    if (normalizedQuery !== "") {
      const searchableText =
        `${item.title} ${item.supplier.businessName} ${item.location.regencyName} ${item.location.districtName}`.toLowerCase();

      if (!searchableText.includes(normalizedQuery)) {
        continue;
      }
    }

    matched.push(item);
  }

  return matched;
};
