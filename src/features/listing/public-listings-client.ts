"use client";

import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { z } from "zod";

import { ApiClientError, toApiClientError } from "@/lib/api-client";
import { LISTING_CATEGORIES } from "@/shared/schemas/listing";
import {
  listingKeys,
  regionKeys,
  type PublicListingsFilters,
} from "@/features/listing/public-listing-keys";

const PUBLIC_LISTING_TYPES = ["paid", "free"] as const;
const BUSINESS_TYPES = ["pabrik", "toko", "bengkel", "lainnya"] as const;

const publicListingItemSchema = z.strictObject({
  id: z.uuid(),
  title: z.string(),
  category: z.enum(LISTING_CATEGORIES),
  listingType: z.enum(PUBLIC_LISTING_TYPES),
  stockQuantity: z.number().int(),
  unit: z.string(),
  pricePerUnit: z.number().int().nullable(),
  location: z.strictObject({
    regencyName: z.string(),
    districtName: z.string(),
  }),
  thumbnailUrl: z.string().nullable(),
  supplier: z.strictObject({
    businessName: z.string(),
    businessType: z.enum(BUSINESS_TYPES),
    isVerified: z.boolean(),
  }),
});

const publicListingsResponseSchema = z.strictObject({
  data: z.array(publicListingItemSchema),
  meta: z.strictObject({
    limit: z.number().int().min(1).max(30),
    hasNextPage: z.boolean(),
    nextCursor: z.string().nullable(),
  }),
});

const regionsResponseSchema = z.strictObject({
  data: z.array(
    z.strictObject({
      id: z.string(),
      name: z.string(),
      districts: z.array(
        z.strictObject({
          id: z.string(),
          name: z.string(),
        }),
      ),
    }),
  ),
});

export type PublicListingItem = z.infer<typeof publicListingItemSchema>;
export type PublicListingsResponse = z.infer<
  typeof publicListingsResponseSchema
>;
export type PublicRegion = z.infer<
  typeof regionsResponseSchema
>["data"][number];

const parseResponse = async <T,>(
  response: Response,
  schema: z.ZodType<T>,
): Promise<T> => {
  if (!response.ok) {
    throw await toApiClientError(response);
  }

  const payload: unknown = await response.json();
  const parsed = schema.safeParse(payload);

  if (!parsed.success) {
    throw new ApiClientError({
      status: 502,
      code: "INVALID_RESPONSE",
      message: "Respons server tidak sesuai dengan kontrak yang diharapkan.",
    });
  }

  return parsed.data;
};

export const fetchPublicListings = async ({
  filters,
  cursor,
  signal,
}: {
  filters: PublicListingsFilters;
  cursor: string | null;
  signal?: AbortSignal;
}): Promise<PublicListingsResponse> => {
  const params = new URLSearchParams({
    limit: String(filters.limit),
    sort: filters.sort,
  });

  if (cursor !== null) {
    params.set("cursor", cursor);
  }

  if (filters.q !== undefined) {
    params.set("q", filters.q);
  }

  if (filters.category !== undefined) {
    params.set("category", filters.category);
  }

  if (filters.type !== undefined) {
    params.set("type", filters.type);
  }

  if (filters.regencyId !== undefined) {
    params.set("regencyId", filters.regencyId);
  }

  if (filters.districtId !== undefined) {
    params.set("districtId", filters.districtId);
  }

  const response = await fetch(`/api/v1/listings?${params.toString()}`, {
    credentials: "same-origin",
    signal,
  });

  return await parseResponse(response, publicListingsResponseSchema);
};

export const fetchRegions = async (
  signal?: AbortSignal,
): Promise<PublicRegion[]> => {
  const response = await fetch("/api/v1/regions", {
    credentials: "same-origin",
    signal,
  });
  const payload = await parseResponse(response, regionsResponseSchema);

  return payload.data;
};

export const usePublicListings = (filters: PublicListingsFilters) =>
  useInfiniteQuery({
    queryKey: listingKeys.infinite(filters),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) =>
      fetchPublicListings({
        filters,
        cursor: pageParam,
        signal,
      }),
    getNextPageParam: (lastPage) => lastPage.meta.nextCursor ?? undefined,
    staleTime: 30_000,
  });

export const usePublicRegions = () =>
  useQuery({
    queryKey: regionKeys.all,
    queryFn: ({ signal }) => fetchRegions(signal),
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 3_600_000,
  });
