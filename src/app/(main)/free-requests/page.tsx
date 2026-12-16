import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { FreeRequestsPageClient } from "@/features/free-request/components/free-requests-page-client";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { listRequesterFreeRequests } from "@/modules/free-request";

export const metadata: Metadata = {
  title: "Permintaan Saya | Swith",
  description:
    "Pantau status pengajuan barang gratis, kelola kuota permintaan menunggu, dan hubungi pemasok setelah disetujui.",
};

const FreeRequestsContent = async () => {
  const session = await auth.api.getSession({ headers: await headers() });

  if (session === null) {
    redirect("/login?callbackUrl=/free-requests");
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true },
  });

  if (user === null) {
    redirect("/login?callbackUrl=/free-requests");
  }

  if (user.role !== "peminta") {
    redirect("/");
  }

  const requests = await listRequesterFreeRequests({
    userId: session.user.id,
    role: user.role,
  });

  return <FreeRequestsPageClient initialRequests={requests} />;
};

const FreeRequestsPage = () => (
  <Suspense
    fallback={
      <div className="mx-auto w-full max-w-7xl px-4 pt-4 pb-28 md:px-6 md:pt-8 md:pb-12">
        <p className="text-muted-foreground text-sm">
          Memuat daftar permintaan barang gratis...
        </p>
      </div>
    }
  >
    <FreeRequestsContent />
  </Suspense>
);

export default FreeRequestsPage;
