import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";

import { SupplierFreeRequestsView } from "@/features/free-request/components/supplier-free-requests-view";
import { auth } from "@/lib/auth";
import { DomainError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import {
  getSupplierFreeRequestsForListing,
  type SupplierFreeRequestListItem,
} from "@/modules/free-request";
import { listingService } from "@/modules/listing/listing-service";
import type { ListingActor } from "@/modules/listing/listing-service";

const loadOwnedListing = async (actor: ListingActor, listingId: string) => {
  try {
    return await listingService.getSupplierListingById(actor, listingId);
  } catch (error) {
    if (error instanceof DomainError) {
      if (error.code === "SUPPLIER_UNVERIFIED") {
        redirect("/profile");
      }

      if (error.code === "FORBIDDEN" || error.code === "NOT_FOUND") {
        notFound();
      }
    }

    throw error;
  }
};

const loadFreeRequests = async (
  actor: ListingActor,
  listingId: string,
): Promise<SupplierFreeRequestListItem[]> => {
  try {
    return await getSupplierFreeRequestsForListing(actor, listingId);
  } catch (error) {
    if (error instanceof DomainError) {
      if (error.code === "UNAUTHENTICATED") {
        redirect(
          `/login?callbackUrl=${encodeURIComponent(
            `/supplier/listings/${listingId}/requests`,
          )}`,
        );
      }

      if (error.code === "FORBIDDEN" || error.code === "NOT_FOUND") {
        notFound();
      }
    }

    throw error;
  }
};

interface SupplierFreeRequestsContentProps {
  params: Promise<{ id: string }>;
}

const SupplierFreeRequestsContent = async ({
  params,
}: SupplierFreeRequestsContentProps) => {
  const [{ id }, requestHeaders] = await Promise.all([params, headers()]);
  const callbackUrl = encodeURIComponent(`/supplier/listings/${id}/requests`);
  const session = await auth.api.getSession({ headers: requestHeaders });

  if (session === null) {
    redirect(`/login?callbackUrl=${callbackUrl}`);
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true },
  });

  if (user === null) {
    redirect(`/login?callbackUrl=${callbackUrl}`);
  }

  if (user.role !== "pemasok") {
    redirect("/");
  }

  const actor: ListingActor = {
    userId: session.user.id,
    role: user.role,
  };
  const listing = await loadOwnedListing(actor, id);

  if (listing.listingType !== "free") {
    notFound();
  }

  const requests = await loadFreeRequests(actor, listing.id);

  return (
    <SupplierFreeRequestsView
      listing={{
        id: listing.id,
        title: listing.title,
        status: listing.status,
        stockQuantity: listing.stockQuantity,
        unit: listing.unit,
      }}
      requests={requests}
    />
  );
};

interface SupplierFreeRequestsPageProps {
  params: Promise<{ id: string }>;
}

export default function SupplierFreeRequestsPage({
  params,
}: SupplierFreeRequestsPageProps) {
  return (
    <div className="mx-auto w-full max-w-4xl px-4 pt-4 pb-28 md:px-6 md:pt-8 md:pb-12">
      <Suspense
        fallback={
          <div className="text-muted-foreground text-sm">
            Memuat permintaan barang gratis...
          </div>
        }
      >
        <SupplierFreeRequestsContent params={params} />
      </Suspense>
    </div>
  );
}
