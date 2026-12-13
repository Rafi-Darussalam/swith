import { PublicListingDetail } from "@/features/listing/components/public-listing-detail";

export default async function ListingDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PublicListingDetail id={id} />;
}
