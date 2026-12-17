import {
  dehydrate,
  HydrationBoundary,
  QueryClient,
} from "@tanstack/react-query";

import { PublicListingsCatalog } from "@/features/listing/components/public-listings-catalog";
import {
  getPublicListings,
  publicListingsQuerySchema,
} from "@/features/listing/public-listings";
import {
  DEFAULT_PUBLIC_LISTINGS_FILTERS,
  listingKeys,
} from "@/features/listing/public-listings-client";

export default async function ListingsPage() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
      },
    },
  });

  const initialQuery = publicListingsQuerySchema.parse(
    DEFAULT_PUBLIC_LISTINGS_FILTERS,
  );

  await queryClient.prefetchInfiniteQuery({
    queryKey: listingKeys.infinite(DEFAULT_PUBLIC_LISTINGS_FILTERS),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) =>
      getPublicListings({
        ...initialQuery,
        cursor: pageParam ?? undefined,
      }),
    getNextPageParam: (lastPage) => lastPage.meta.nextCursor ?? undefined,
  });

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <PublicListingsCatalog />
    </HydrationBoundary>
  );
}
