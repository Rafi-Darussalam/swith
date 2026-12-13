import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { SupplierListingsManager } from "@/features/listing/components/supplier-listings-manager";
import { auth } from "@/lib/auth";

export default async function SupplierListingsPage() {
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session) {
    redirect("/login?callbackUrl=%2Fsupplier%2Flistings");
  }

  if (session.user.role !== "pemasok") {
    redirect("/profile");
  }

  return <SupplierListingsManager />;
}
