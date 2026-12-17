"use client";

import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { z } from "zod";

import type { ListingCategory, ListingType } from "@/generated/prisma/enums";
import { ApiClientError, toApiClientError } from "@/lib/api-client";
import { LISTING_CATEGORIES } from "@/shared/schemas/listing";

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
export type PublicRegion = z.infer<typeof regionsResponseSchema>["data"][number];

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

export const DEFAULT_PUBLIC_LISTINGS_FILTERS: PublicListingsFilters = {
  limit: 20,
  sort: "newest",
};

export const normalizePublicListingsFilters = (
  input: PublicListingsFilterInput,
): PublicListingsFilters => {
  const query = input.q?.trim();
  const listingTypes = input.listingTypes ?? [];
  const type =
    listingTypes.length === 1 &&
    (listingTypes[0] === "paid" || listingTypes[0] === "free")
      ? listingTypes[0]
      : undefined;

  return {
    q: query === "" ? undefined : query,
    category:
      input.category !== undefined &&
      LISTING_CATEGORIES.includes(
        input.category as (typeof LISTING_CATEGORIES)[number],
      )
        ? (input.category as ListingCategory)
        : undefined,
    type: type as ListingType | undefined,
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
};

export const regionKeys = {
  all: ["regions"] as const,
};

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
    throw new ApiClientError(
      "Respons server tidak sesuai dengan kontrak yang diharapkan.",
      response.status,
      "INVALID_RESPONSE",
    );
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
