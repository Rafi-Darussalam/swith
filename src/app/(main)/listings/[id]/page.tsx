import { connection } from "next/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Skeleton } from "@/components/skeleton";
import { PublicListingDetailClient } from "@/features/listing/components/public-listing-detail-client";
import {
  getPublicListingDetail,
  listingIdSchema,
} from "@/features/listing/public-listing-detail";

type ListingDetailPageProps = {
  params: Promise<{ id: string }>;
};

const ListingDetailFallback = () => (
  <main className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 pt-4 pb-24 md:px-6 md:py-6 lg:px-8">
    <div className="rounded-xl border p-4 md:p-6">
      <div className="grid gap-6 lg:grid-cols-2">
        <Skeleton
          shape="block"
          className="h-[280px] w-full rounded-lg md:h-[360px]"
        />
        <div className="flex flex-col gap-4">
          <Skeleton shape="line" width="72%" height={18} />
          <Skeleton shape="line" width="100%" height={30} />
          <Skeleton shape="block" width="100%" height={104} />
          <Skeleton shape="block" width="100%" height={136} />
        </div>
      </div>
    </div>
  </main>
);

const ListingDetailContent = async ({ params }: ListingDetailPageProps) => {
  await connection();

  const { id } = await params;
  const parsedId = listingIdSchema.safeParse(id);

  if (!parsedId.success) {
    notFound();
  }

  const listing = await getPublicListingDetail(parsedId.data);

  if (listing === null) {
    notFound();
  }

  return <PublicListingDetailClient listing={listing} />;
};

export default function ListingDetailPage({
  params,
}: ListingDetailPageProps) {
  return (
    <Suspense fallback={<ListingDetailFallback />}>
      <ListingDetailContent params={params} />
    </Suspense>
  );
}
