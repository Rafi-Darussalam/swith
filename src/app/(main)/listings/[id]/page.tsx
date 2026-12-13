import { notFound } from "next/navigation";

import { PublicListingDetail } from "@/features/listing/components/public-listing-detail";
import { DEMO_LISTINGS } from "@/features/listing/mock/demo-listings";

export default async function ListingDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const item = DEMO_LISTINGS.find(
    (listing) => listing.id === id && listing.status === "active"
  );

  if (!item) {
    notFound();
  }

  return <PublicListingDetail item={item} />;
}
