"use client";

import { ArrowRightIcon } from "lucide-react";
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
import { DisputeStatusBadge } from "./dispute-status-badge";

export const DisputeTable = ({ items }: { items: OrderDisputeListItem[] }) => {
  const [statusFilter, setStatusFilter] = useState<DisputeStatusFilter>("open");

  const visibleItems = items.filter((item) => {
    if (statusFilter === "open") {
      return item.decision === null;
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
    <div className="flex flex-col gap-4">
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
              <TableHead>Total</TableHead>
              <TableHead>Alasan laporan</TableHead>
              <TableHead>Waktu laporan</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visibleItems.map((item) => (
              <TableRow key={item.disputeId}>
                <TableCell className="font-mono text-xs font-medium">
                  {item.orderCode}
                </TableCell>
                <TableCell>{item.requesterName}</TableCell>
                <TableCell>{item.supplierName}</TableCell>
                <TableCell className="tabular-nums">
                  {formatCurrency(item.totalAmount)}
                </TableCell>
                <TableCell className="max-w-xs truncate">
                  {item.reason}
                </TableCell>
                <TableCell>
                  <time dateTime={item.reportedAt}>
                    {formatDateTime(item.reportedAt)}
                  </time>
                </TableCell>
                <TableCell>
                  <DisputeStatusBadge decision={item.decision} />
                </TableCell>
                <TableCell className="text-right">
                  <Button
                    aria-label={`Lihat detail sengketa ${item.orderCode}`}
                    nativeButton={false}
                    render={<Link href={`/admin/disputes/${item.disputeId}`} />}
                    size="sm"
                    variant="outline"
                  >
                    Lihat detail
                    <ArrowRightIcon />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
};
