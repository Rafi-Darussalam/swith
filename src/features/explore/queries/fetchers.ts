import { z } from "zod";

import type { RegionOption } from "@/features/explore/dummy-listings";
import {
  ALL_VALUE,
  PAGE_LIMIT,
  publicListingsResponseSchema,
} from "@/features/explore/explore-utils";
import type { ExploreListingsFilterParams } from "@/features/explore/queries/keys";
import {
  type ExploreListingDetail,
  getDummyListingDetail,
  publicListingDetailResponseSchema,
} from "@/features/listing/listing-detail-utils";
import { fetchJson } from "@/lib/api-client";

const regionsResponseSchema = z.object({
  data: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      districts: z.array(
        z.object({
          id: z.string(),
          name: z.string(),
        }),
      ),
    }),
  ),
});

export type PublicListingsPage = z.infer<typeof publicListingsResponseSchema>;

export const REGIONS_GC_TIME_MS = 3_600_000;

export const fetchRegions = async (
  signal?: AbortSignal,
): Promise<RegionOption[]> => {
  const result = await fetchJson("/api/v1/regions", regionsResponseSchema, {
    signal,
    fallbackErrorMessage: "Gagal memuat daftar wilayah.",
  });

  return result.data;
};

export const buildListingsQueryString = (
  filters: ExploreListingsFilterParams,
  page: number,
) => {
  const params = new URLSearchParams();

  params.set("page", String(page));
  params.set("limit", String(PAGE_LIMIT));
  params.set("sort", "newest");

  if (filters.type !== ALL_VALUE) {
    params.set("type", filters.type);
  }

  if (filters.category !== ALL_VALUE) {
    params.set("category", filters.category);
  }

  if (filters.regencyId !== ALL_VALUE) {
    params.set("regencyId", filters.regencyId);
  }

  if (filters.districtId !== ALL_VALUE) {
    params.set("districtId", filters.districtId);
  }

  const trimmedQuery = filters.q.trim();

  if (trimmedQuery !== "") {
    params.set("q", trimmedQuery);
  }

  return params.toString();
};

export const fetchPublicListingsPage = async (
  filters: ExploreListingsFilterParams,
  page: number,
  signal?: AbortSignal,
): Promise<PublicListingsPage> => {
  const queryString = buildListingsQueryString(filters, page);

  return fetchJson(
    `/api/v1/listings?${queryString}`,
    publicListingsResponseSchema,
    {
      signal,
      cache: "no-store",
      fallbackErrorMessage:
        "Gagal memuat daftar material terbaru dari server. Data contoh tetap ditampilkan.",
      invalidFormatMessage: "Format data katalog dari server tidak sesuai.",
    },
  );
};

export const getNextListingsPageParam = (
  lastPage: PublicListingsPage,
): number | undefined => {
  if (lastPage.meta.totalPages <= 0) {
    return undefined;
  }

  if (lastPage.meta.page >= lastPage.meta.totalPages) {
    return undefined;
  }

  return lastPage.meta.page + 1;
};

export const fetchPublicListingDetail = async (
  listingId: string,
  signal?: AbortSignal,
): Promise<ExploreListingDetail> => {
  const dummyDetail = getDummyListingDetail(listingId);

  if (dummyDetail !== null) {
    return dummyDetail;
  }

  const result = await fetchJson(
    `/api/v1/listings/${encodeURIComponent(listingId)}`,
    publicListingDetailResponseSchema,
    {
      signal,
      fallbackErrorMessage: "Gagal memuat detail barang. Silakan coba lagi.",
      invalidFormatMessage: "Format data detail barang tidak sesuai.",
    },
  );

  return result.data;
};
