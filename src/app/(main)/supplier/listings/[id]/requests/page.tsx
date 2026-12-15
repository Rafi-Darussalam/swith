import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";

import { SupplierIncomingRequestsView } from "@/features/free-request/components/supplier-incoming-requests-view";
import { auth } from "@/lib/auth";
import { DomainError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { supplierIncomingRequestService } from "@/modules/free-request/supplier-incoming-request-prisma-adapter";
import type { ListingActor } from "@/modules/listing/listing-service";

interface SupplierIncomingRequestsContentProps {
  params: Promise<{ id: string }>;
}

const SupplierIncomingRequestsContent = async ({
  params,
}: SupplierIncomingRequestsContentProps) => {
  const [{ id }, requestHeaders] = await Promise.all([params, headers()]);
  const session = await auth.api.getSession({ headers: requestHeaders });

  if (session === null) {
    redirect(`/login?callbackUrl=/supplier/listings/${id}/requests`);
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true },
  });
  if (user === null) {
    redirect(`/login?callbackUrl=/supplier/listings/${id}/requests`);
  }
  if (user.role !== "pemasok") {
    redirect("/");
  }

  try {
    const actor: ListingActor = { userId: session.user.id, role: user.role };
    const result =
      await supplierIncomingRequestService.listSupplierIncomingRequests(
        actor,
        id,
      );

    return (
      <SupplierIncomingRequestsView
        listingTitle={result.listing.title}
        requests={result.requests}
      />
    );
  } catch (error) {
    if (error instanceof DomainError) {
      if (error.code === "SUPPLIER_UNVERIFIED") {
        redirect("/profile");
      }
      if (
        error.code === "FORBIDDEN" ||
        error.code === "NOT_FOUND" ||
        error.code === "INVALID_STATE_TRANSITION"
      ) {
        notFound();
      }
    }
    throw error;
  }
};

interface SupplierIncomingRequestsPageProps {
  params: Promise<{ id: string }>;
}

export default function SupplierIncomingRequestsPage({
  params,
}: SupplierIncomingRequestsPageProps) {
  return (
    <div className="mx-auto w-full max-w-4xl px-4 pt-4 pb-28 md:px-6 md:pt-8 md:pb-12">
      <Suspense
        fallback={
          <div className="text-muted-foreground text-sm">
            Memuat permintaan masuk...
          </div>
        }
      >
        <SupplierIncomingRequestsContent params={params} />
      </Suspense>
    </div>
  );
}
