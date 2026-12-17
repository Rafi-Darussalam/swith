import { connection } from "next/server";
import { notFound } from "next/navigation";

import { PublicListingDetailClient } from "@/features/listing/components/public-listing-detail-client";
import {
  getPublicListingDetail,
  listingIdSchema,
} from "@/features/listing/public-listing-detail";

type ListingDetailPageProps = {
  params: Promise<{ id: string }>;
};

export default async function ListingDetailPage({
  params,
}: ListingDetailPageProps) {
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
}
