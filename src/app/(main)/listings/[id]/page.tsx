import { Suspense } from "react";

import { PublicListingDetail } from "@/features/listing/components/public-listing-detail";

async function ListingDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return <PublicListingDetail id={id} />;
}

export default function ListingDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl animate-pulse px-4 py-8">
          <div className="grid gap-8 md:grid-cols-2">
            <div className="aspect-square rounded-2xl bg-muted" />
            <div className="space-y-4">
              <div className="h-8 w-4/5 rounded bg-muted" />
              <div className="h-5 w-2/5 rounded bg-muted" />
              <div className="h-32 rounded-2xl bg-muted" />
            </div>
          </div>
        </div>
      }
    >
      <ListingDetailContent params={params} />
    </Suspense>
  );
}
