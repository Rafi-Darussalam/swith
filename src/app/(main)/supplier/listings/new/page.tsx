import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { CreateListingForm } from "@/features/listing/components/create-listing-form";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const NewListingContent = async () => {
  const session = await auth.api.getSession({ headers: await headers() });

  if (session === null) {
    redirect("/login?callbackUrl=/supplier/listings/new");
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      role: true,
      supplierProfile: {
        select: {
          verificationStatus: true,
          activeSubmissionId: true,
        },
      },
    },
  });

  if (user === null) {
    redirect("/login?callbackUrl=/supplier/listings/new");
  }

  if (user.role !== "pemasok") {
    redirect("/");
  }

  const isVerifiedSupplier =
    user.supplierProfile?.verificationStatus === "verified" &&
    user.supplierProfile.activeSubmissionId !== null;

  return <CreateListingForm isVerifiedSupplier={isVerifiedSupplier} />;
};

export default function NewSupplierListingPage() {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 pt-4 pb-28 md:px-6 md:pt-8 md:pb-12">
      <Suspense
        fallback={
          <div className="text-muted-foreground text-sm">
            Memuat formulir...
          </div>
        }
      >
        <NewListingContent />
      </Suspense>
    </div>
  );
}
