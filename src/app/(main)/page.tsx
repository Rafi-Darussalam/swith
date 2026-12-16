import type { Metadata } from "next";
import { Suspense } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { ExploreBanner } from "@/features/explore/components/explore-banner";
import { ExploreCatalog } from "@/features/explore/components/explore-catalog";
import { ExploreCtaBanner } from "@/features/explore/components/explore-cta-banner";

export const metadata: Metadata = {
  title: "Jelajah Material | Swith",
  description:
    "Temukan material surplus dan barang layak pakai dari pemasok terverifikasi untuk kebutuhan produksi UMKM.",
};

const ExploreCatalogFallback = () => (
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

export default function Home() {
  return (
    <div className="flex w-full flex-col">
      <ExploreBanner />
      <Suspense fallback={<ExploreCatalogFallback />}>
        <ExploreCatalog />
      </Suspense>
      <ExploreCtaBanner />
    </div>
  );
}
