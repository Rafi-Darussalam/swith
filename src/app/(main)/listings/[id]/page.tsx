import type { Metadata } from "next";
import { Suspense } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { ListingDetailView } from "@/features/listing/components/listing-detail-view";
import {
  type ExploreListingDetail,
  getDummyListingDetail,
} from "@/features/listing/listing-detail-utils";
import {
  getPublicListingDetail,
  listingIdSchema,
} from "@/features/listing/public-listing-detail";

interface ListingDetailPageProps {
  params: Promise<{ id: string }>;
}

export const metadata: Metadata = {
  title: "Detail Material | Swith",
  description:
    "Lihat detail material surplus, stok, lokasi, dan status verifikasi pemasok di Swith.",
};

const resolveListingDetail = async (
  id: string,
): Promise<{
  detail: ExploreListingDetail | null;
  status: "ready" | "not_found" | "fetch";
}> => {
  const dummyDetail = getDummyListingDetail(id);

  if (dummyDetail !== null) {
    return { detail: dummyDetail, status: "ready" };
  }

  const parsedId = listingIdSchema.safeParse(id);

  if (!parsedId.success) {
    return { detail: null, status: "not_found" };
  }

  try {
    const detail = await getPublicListingDetail(parsedId.data);

    if (detail === null) {
      return { detail: null, status: "not_found" };
    }

    return { detail, status: "ready" };
  } catch {
    return { detail: null, status: "fetch" };
  }
};

const ListingDetailPageFallback = () => (
  <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 pt-5 pb-28 sm:px-6 sm:pt-6 sm:pb-12 lg:px-8">
    <Skeleton className="h-5 w-48 rounded-md" />
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:gap-10">
      <div className="flex flex-col-reverse gap-3 sm:flex-row lg:col-span-6">
        <div className="flex flex-row gap-2 sm:w-20 sm:flex-col">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="size-16 rounded-lg sm:size-20" />
          ))}
        </div>
        <Skeleton className="aspect-4/3 flex-1 rounded-xl sm:aspect-square" />
      </div>
      <div className="flex flex-col gap-5 lg:col-span-6">
        <Skeleton className="h-6 w-40 rounded-full" />
        <Skeleton className="h-9 w-4/5 rounded-md" />
        <Skeleton className="h-9 w-48 rounded-md" />
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-12 w-full rounded-lg" />
      </div>
    </div>
  </div>
);

const ListingDetailContent = async ({ params }: ListingDetailPageProps) => {
  const { id } = await params;
  const { detail, status } = await resolveListingDetail(id);

  return (
    <ListingDetailView
      listingId={id}
      initialDetail={detail}
      initialStatus={status}
    />
  );
};

export default function ListingDetailPage({ params }: ListingDetailPageProps) {
  return (
    <Suspense fallback={<ListingDetailPageFallback />}>
      <ListingDetailContent params={params} />
    </Suspense>
  );
}
