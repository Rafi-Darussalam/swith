import type { Metadata } from "next";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { DisputeTable } from "@/features/admin/components/disputes/dispute-table";
import { requireAdminSession } from "@/modules/admin/admin-session";
import { disputeService } from "@/modules/order/dispute-service";

export const metadata: Metadata = { title: "Laporan Sengketa" };

const DisputeQueue = async () => {
  const { actor } = await requireAdminSession("/admin/disputes");
  const items = await disputeService.listOrderDisputes(actor);

  return <DisputeTable items={items} />;
};

const DisputesPage = () => (
  <div className="flex flex-col gap-6">
    <div>
      <h1 className="text-xl font-semibold">Laporan Sengketa</h1>
      <p className="text-muted-foreground text-sm">
        Tinjau laporan masalah pesanan berbayar dan tetapkan pelepasan atau
        pengembalian dana.
      </p>
    </div>
    <Card>
      <CardContent>
        <Suspense fallback={<Skeleton aria-busy className="h-64" />}>
          <DisputeQueue />
        </Suspense>
      </CardContent>
    </Card>
  </div>
);

export default DisputesPage;
