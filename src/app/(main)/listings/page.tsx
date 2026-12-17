import { Suspense } from "react";
import { connection } from "next/server";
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
} from "@/features/listing/public-listing-keys";
import { Skeleton } from "@/components/skeleton";

const ListingsFallback = () => (
  <main className="mx-auto flex w-full max-w-[1200px] flex-col gap-6 px-4 pt-4 pb-24 md:px-6 md:py-6 lg:px-8">
    <h1 className="text-lg font-semibold tracking-tight">Katalog</h1>
    <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-3 lg:gap-5">
      {Array.from({ length: 6 }, (_, index) => (
        <div
          key={index}
          className="border-border flex flex-col gap-3 rounded-xl border p-3 sm:p-4"
        >
          <Skeleton className="h-[140px] w-full rounded-lg sm:h-[180px]" />
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-5 w-full" />
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="h-9 w-full" />
        </div>
      ))}
    </div>
  </main>
);

const ListingsContent = async () => {
  await connection();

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
};

export default function ListingsPage() {
  return (
    <Suspense fallback={<ListingsFallback />}>
      <ListingsContent />
    </Suspense>
  );
}
