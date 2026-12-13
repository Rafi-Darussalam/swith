import { headers } from "next/headers";
import { notFound } from "next/navigation";

import { PublicListingDetail } from "@/features/listing/components/public-listing-detail";
import { auth } from "@/lib/auth";
import { DEMO_LISTINGS } from "@/features/listing/mock/demo-listings";

export default async function ListingDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [{ id }, session] = await Promise.all([
    params,
    auth.api.getSession({ headers: await headers() }),
  ]);

  const item = DEMO_LISTINGS.find(
    (listing) =>
      listing.id === id &&
      listing.status === "active" &&
      listing.supplierVerified
  );

  if (!item) {
    notFound();
  }

  const actionMode = !session
    ? "guest"
    : session.user.role === "peminta"
      ? "requester"
      : "restricted";

  return <PublicListingDetail item={item} actionMode={actionMode} />;
}
