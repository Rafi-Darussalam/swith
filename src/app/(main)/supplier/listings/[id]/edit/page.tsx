import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";

import { EditListingForm } from "@/features/listing/components/edit-listing-form";
import { auth } from "@/lib/auth";
import { DomainError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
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

interface EditListingContentProps {
  params: Promise<{ id: string }>;
}

const EditListingContent = async ({ params }: EditListingContentProps) => {
  const [{ id }, requestHeaders] = await Promise.all([params, headers()]);
  const session = await auth.api.getSession({ headers: requestHeaders });

  if (session === null) {
    redirect(`/login?callbackUrl=/supplier/listings/${id}/edit`);
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true },
  });

  if (user === null) {
    redirect(`/login?callbackUrl=/supplier/listings/${id}/edit`);
  }

  if (user.role !== "pemasok") {
    redirect("/");
  }

  const listing = await loadOwnedListing(
    { userId: session.user.id, role: user.role },
    id,
  );

  return <EditListingForm listing={listing} />;
};

interface EditSupplierListingPageProps {
  params: Promise<{ id: string }>;
}

export default function EditSupplierListingPage({
  params,
}: EditSupplierListingPageProps) {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 pt-4 pb-28 md:px-6 md:pt-8 md:pb-12">
      <Suspense
        fallback={
          <div className="text-muted-foreground text-sm">
            Memuat formulir edit postingan...
          </div>
        }
      >
        <EditListingContent params={params} />
      </Suspense>
    </div>
  );
}
