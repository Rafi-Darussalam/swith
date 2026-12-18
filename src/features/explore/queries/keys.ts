import type {
  CategoryFilterValue,
  TypeFilterValue,
} from "@/features/explore/explore-utils";

export interface ExploreListingsFilterParams {
  q: string;
  type: TypeFilterValue;
  category: CategoryFilterValue;
  regencyId: string;
  districtId: string;
}

export const exploreQueryKeys = {
  regions: () => ["regions"] as const,
  listings: {
    all: () => ["listings"] as const,
    infinite: (filters: ExploreListingsFilterParams) =>
      ["listings", "infinite", filters] as const,
    detail: (listingId: string) => ["listings", "detail", listingId] as const,
  },
};
