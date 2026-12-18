import { Suspense } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { ExploreCatalog } from "@/features/explore/components/explore-catalog";

const ListingsFallback = () => (
  <div className="flex w-full flex-col gap-5 px-4 pt-5 pb-28 sm:px-6 sm:pt-6 sm:pb-12 lg:px-8">
    <Skeleton className="h-10 w-full rounded-md" />
    <div className="flex gap-2">
      <Skeleton className="h-8 w-20 rounded-full" />
      <Skeleton className="h-8 w-24 rounded-full" />
      <Skeleton className="h-8 w-20 rounded-full" />
    </div>
    <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
      {Array.from({ length: 10 }, (_, index) => (
        <Skeleton key={index} className="aspect-4/5 w-full rounded-xl" />
      ))}
    </div>
  </div>
);

export default function ListingsPage() {
  return (
    <Suspense fallback={<ListingsFallback />}>
      <ExploreCatalog />
    </Suspense>
  );
}
