import Link from "next/link";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { SupplierListingForm } from "@/features/listing/components/supplier-listing-form";
import { MY_DEMO_LISTINGS } from "@/features/listing/mock/my-demo-listings";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export default async function EditSupplierListingPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session) {
    redirect("/login?callbackUrl=%2Fsupplier%2Flistings");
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

  if (user?.role !== "pemasok") {
    redirect("/profile");
  }

  const isVerified =
    user.supplierProfile?.verificationStatus === "verified" &&
    user.supplierProfile.activeSubmissionId !== null;

  if (!isVerified) {
    return (
      <main className="mx-auto w-full max-w-3xl px-4 py-10">
        <Alert>
          <AlertTitle>Verifikasi diperlukan</AlertTitle>
          <AlertDescription>
            Hanya pemasok terverifikasi yang dapat mengelola postingan barang.
          </AlertDescription>
        </Alert>
        <Button render={<Link href="/profile" />} className="mt-4">
          Buka profil usaha
        </Button>
      </main>
    );
  }

  const { id } = await params;
  const item = MY_DEMO_LISTINGS.find((listing) => listing.id === id);

  if (!item || item.status === "closed") {
    notFound();
  }

  return <SupplierListingForm mode="edit" initialItem={item} />;
}
