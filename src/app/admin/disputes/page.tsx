import type { Metadata } from "next";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { DisputeStatusFilter } from "@/features/admin/components/disputes/dispute-filters";
import { DisputeTable } from "@/features/admin/components/disputes/dispute-table";
import { requireAdminSession } from "@/modules/admin/admin-session";
import { disputeService } from "@/modules/order/dispute-service";

export const metadata: Metadata = { title: "Laporan Sengketa" };

const VALID_DISPUTE_FILTERS = new Set<DisputeStatusFilter>([
  "all",
  "open",
  "decided",
  "needs_action",
]);

const resolveInitialFilter = (
  rawFilter: string | string[] | undefined,
): DisputeStatusFilter => {
  const value = Array.isArray(rawFilter) ? rawFilter.at(0) : rawFilter;

  if (
    value !== undefined &&
    VALID_DISPUTE_FILTERS.has(value as DisputeStatusFilter)
  ) {
    return value as DisputeStatusFilter;
  }

  return "open";
};

const DisputeQueue = async ({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string | string[] }>;
}) => {
  const [{ actor }, resolvedSearchParams] = await Promise.all([
    requireAdminSession("/admin/disputes"),
    searchParams,
  ]);
  const items = await disputeService.listOrderDisputes(actor);
  const initialFilter = resolveInitialFilter(resolvedSearchParams.filter);

  return <DisputeTable initialFilter={initialFilter} items={items} />;
};

const DisputesPage = ({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string | string[] }>;
}) => (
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
          <DisputeQueue searchParams={searchParams} />
        </Suspense>
      </CardContent>
    </Card>
  </div>
);

export default DisputesPage;
