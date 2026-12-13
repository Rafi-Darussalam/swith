import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { SupplierListingForm } from "@/features/listing/components/supplier-listing-form";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export default async function NewSupplierListingPage() {
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session) {
    redirect("/login?callbackUrl=%2Fsupplier%2Flistings%2Fnew");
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
            Pemasok harus terverifikasi sebelum dapat membuat postingan barang.
          </AlertDescription>
        </Alert>
        <Button render={<Link href="/profile" />} className="mt-4">
          Buka profil usaha
        </Button>
      </main>
    );
  }

  return <SupplierListingForm mode="create" />;
}
