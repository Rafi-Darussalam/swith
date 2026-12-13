import { notFound, redirect } from "next/navigation";
import { headers } from "next/headers";

import { SupplierListingForm } from "@/features/listing/components/supplier-listing-form";
import { MY_DEMO_LISTINGS } from "@/features/listing/mock/my-demo-listings";
import { auth } from "@/lib/auth";

export default async function EditSupplierListingPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session) {
    redirect("/login?callbackUrl=%2Fsupplier%2Flistings");
  }

  if (session.user.role !== "pemasok") {
    redirect("/profile");
  }

  const { id } = await params;
  const item = MY_DEMO_LISTINGS.find((listing) => listing.id === id);

  if (!item || item.status === "closed") {
    notFound();
  }

  return <SupplierListingForm mode="edit" initialItem={item} />;
}
