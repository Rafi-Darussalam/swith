"use client";

import { ArrowRightIcon, RefreshCwIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { OrderDisputeListItem } from "@/modules/order/dispute-service";

import { formatCurrency, formatDateTime } from "../../lib/format";
import { DisputeEmptyState } from "./dispute-empty-state";
import { DisputeFilters } from "./dispute-filters";
import type { DisputeStatusFilter } from "./dispute-filters";
import {
  DisputeStatusBadge,
  SettlementStatusBadge,
} from "./dispute-status-badge";

export const DisputeTable = ({
  items,
  initialFilter = "open",
}: {
  items: OrderDisputeListItem[];
  initialFilter?: DisputeStatusFilter;
}) => {
  const [statusFilter, setStatusFilter] =
    useState<DisputeStatusFilter>(initialFilter);

  const visibleItems = items.filter((item) => {
    if (statusFilter === "open") {
      return item.decision === null;
    }

    if (statusFilter === "needs_action") {
      return item.settlementNeedsAction;
    }

    if (statusFilter === "decided") {
      return item.decision !== null;
    }

    return true;
  });

  if (items.length === 0) {
    return <DisputeEmptyState />;
  }

  return (
    <div className="flex min-w-0 w-full flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-muted-foreground text-sm">
          {visibleItems.length} dari {items.length} laporan sengketa.
        </p>
        <DisputeFilters onChange={setStatusFilter} value={statusFilter} />
      </div>
      {visibleItems.length === 0 ? (
        <DisputeEmptyState filtered />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Kode pesanan</TableHead>
              <TableHead>Peminta</TableHead>
              <TableHead>Pemasok</TableHead>
              <TableHead>Nominal</TableHead>
              <TableHead>Waktu laporan</TableHead>
              <TableHead>Keputusan</TableHead>
              <TableHead>Settlement</TableHead>
              <TableHead className="text-right">Tindakan</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visibleItems.map((item) => {
              const needsRetry =
                item.decision !== null && item.settlementNeedsAction;

              return (
                <TableRow key={item.disputeId}>
                  <TableCell className="font-mono text-xs font-medium">
                    {item.orderCode}
                  </TableCell>
                  <TableCell>{item.requesterName}</TableCell>
                  <TableCell>{item.supplierName}</TableCell>
                  <TableCell className="tabular-nums">
                    {formatCurrency(item.totalAmount)}
                  </TableCell>
                  <TableCell>
                    <time dateTime={item.reportedAt}>
                      {formatDateTime(item.reportedAt)}
                    </time>
                  </TableCell>
                  <TableCell>
                    <DisputeStatusBadge decision={item.decision} />
                  </TableCell>
                  <TableCell>
                    <SettlementStatusBadge status={item.settlementStatus} />
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      aria-label={
                        needsRetry
                          ? `Retry settlement ${item.orderCode}`
                          : `Lihat detail sengketa ${item.orderCode}`
                      }
                      nativeButton={false}
                      render={
                        <Link href={`/admin/disputes/${item.disputeId}`} />
                      }
                      size="sm"
                      variant={needsRetry ? "destructive" : "outline"}
                    >
                      {needsRetry ? (
                        <>
                          <RefreshCwIcon />
                          Retry settlement
                        </>
                      ) : (
                        <>
                          Lihat detail
                          <ArrowRightIcon />
                        </>
                      )}
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
    </div>
  );
};
