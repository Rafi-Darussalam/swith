import { connection } from "next/server";
import { Suspense } from "react";
import {
  dehydrate,
  HydrationBoundary,
  QueryClient,
} from "@tanstack/react-query";

import { Skeleton } from "@/components/skeleton";
import { PublicListingsCatalog } from "@/features/listing/components/public-listings-catalog";
import { getPublicListings } from "@/features/listing/public-listings";
import {
  DEFAULT_PUBLIC_LISTINGS_FILTERS,
  listingKeys,
} from "@/features/listing/public-listing-keys";
const ListingsFallback = () => (
  <main className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 pt-4 pb-24 md:px-6 md:py-6 lg:px-8">
    <h1 className="text-lg font-semibold tracking-tight">Katalog</h1>
    <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-3 lg:gap-5">
      {Array.from(
        { length: DEFAULT_PUBLIC_LISTINGS_FILTERS.limit },
        (_, index) => (
          <div
            key={index}
            className="border-border flex flex-col gap-3 rounded-lg border p-3 sm:p-4 md:p-5"
          >
            <Skeleton
              shape="block"
              className="h-[140px] w-full rounded-lg sm:h-[180px] md:h-[220px]"
            />
            <Skeleton shape="line" width="66%" height={16} />
            <Skeleton shape="line" width="100%" height={20} />
            <Skeleton shape="line" width="50%" height={16} />
            <Skeleton
              shape="block"
              width="100%"
              height={36}
              className="rounded-md"
            />
          </div>
        ),
      )}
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

  await queryClient.prefetchInfiniteQuery({
    queryKey: listingKeys.infinite(DEFAULT_PUBLIC_LISTINGS_FILTERS),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) =>
      getPublicListings({
        ...DEFAULT_PUBLIC_LISTINGS_FILTERS,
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
