import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { SupplierListingsManager } from "@/features/listing/components/supplier-listings-manager";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export default async function SupplierListingsPage() {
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
            Daftar dan pengelolaan postingan hanya tersedia bagi pemasok yang
            sudah terverifikasi.
          </AlertDescription>
        </Alert>
        <Button render={<a href="/profile" />} className="mt-4">
          Buka profil usaha
        </Button>
      </main>
    );
  }

  return <SupplierListingsManager />;
}
