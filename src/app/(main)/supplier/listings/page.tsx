import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { SupplierListingsView } from "@/features/listing/components/supplier-listings-view";
import { auth } from "@/lib/auth";
import { DomainError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { listingService } from "@/modules/listing/listing-service";
import type { ListingActor } from "@/modules/listing/listing-service";

const loadSupplierListings = async (actor: ListingActor) => {
  try {
    return await listingService.listSupplierListings(actor);
  } catch (error) {
    if (error instanceof DomainError && error.code === "SUPPLIER_UNVERIFIED") {
      redirect("/profile");
    }

    throw error;
  }
};

const SupplierListingsContent = async () => {
  const session = await auth.api.getSession({ headers: await headers() });

  if (session === null) {
    redirect("/login?callbackUrl=/supplier/listings");
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true },
  });

  if (user === null) {
    redirect("/login?callbackUrl=/supplier/listings");
  }

  if (user.role !== "pemasok") {
    redirect("/");
  }

  const listings = await loadSupplierListings({
    userId: session.user.id,
    role: user.role,
  });

  return <SupplierListingsView listings={listings} />;
};

export default function SupplierListingsPage() {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 pt-4 pb-28 md:px-6 md:pt-8 md:pb-12">
      <Suspense
        fallback={
          <div className="text-muted-foreground text-sm">
            Memuat daftar postingan...
          </div>
        }
      >
        <SupplierListingsContent />
      </Suspense>
    </div>
  );
}
