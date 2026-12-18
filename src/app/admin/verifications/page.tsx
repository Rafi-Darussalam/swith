import type { Metadata } from "next";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { VerificationTable } from "@/features/admin/components/verifications/verification-table";
import { requireAdminSession } from "@/modules/admin/admin-session";
import { verificationService } from "@/modules/profile/verification-service";

export const metadata: Metadata = { title: "Antrean Verifikasi" };

const VerificationQueue = async () => {
  const { actor } = await requireAdminSession("/admin/verifications");
  const items =
    await verificationService.listPendingSupplierVerifications(actor);

  return <VerificationTable items={items} />;
};

const VerificationsPage = () => (
  <div className="flex flex-col gap-6">
    <div>
      <h1 className="text-xl font-semibold">Antrean Verifikasi</h1>
      <p className="text-muted-foreground text-sm">
        Tinjau pengajuan awal dan revisi profil Pemasok yang menunggu keputusan.
      </p>
    </div>
    <Card>
      <CardContent>
        <Suspense fallback={<Skeleton aria-busy className="h-64" />}>
          <VerificationQueue />
        </Suspense>
      </CardContent>
    </Card>
  </div>
);

export default VerificationsPage;
