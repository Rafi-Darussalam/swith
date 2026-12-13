import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { SupplierListingForm } from "@/features/listing/components/supplier-listing-form";
import { auth } from "@/lib/auth";

export default async function NewSupplierListingPage() {
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session) {
    redirect("/login?callbackUrl=%2Fsupplier%2Flistings%2Fnew");
  }

  if (session.user.role !== "pemasok") {
    redirect("/profile");
  }

  return <SupplierListingForm mode="create" />;
}
