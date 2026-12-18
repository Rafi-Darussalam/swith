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
import type { PendingVerificationItem } from "@/modules/profile/verification-service";

import { BUSINESS_TYPE_LABELS, formatDateTime } from "../../lib/format";
import { VerificationEmptyState } from "./verification-empty-state";
import { VerificationFilters } from "./verification-filters";
import type { SubmissionTypeFilter } from "./verification-filters";
import { SubmissionTypeBadge } from "./verification-status-badge";

export const VerificationTable = ({
  items,
}: {
  items: PendingVerificationItem[];
}) => {
  const [typeFilter, setTypeFilter] = useState<SubmissionTypeFilter>("all");
  const visibleItems =
    typeFilter === "all"
      ? items
      : items.filter((item) => item.submissionType === typeFilter);

  if (items.length === 0) {
    return <VerificationEmptyState />;
  }

  return (
    <div className="flex min-w-0 w-full flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-muted-foreground text-sm">
          {visibleItems.length} dari {items.length} pengajuan, terlama di atas.
        </p>
        <VerificationFilters onChange={setTypeFilter} value={typeFilter} />
      </div>
      {visibleItems.length === 0 ? (
        <VerificationEmptyState filtered />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nama usaha</TableHead>
              <TableHead>Jenis usaha</TableHead>
              <TableHead>Wilayah</TableHead>
              <TableHead>Tanggal pengajuan</TableHead>
              <TableHead>Jenis pengajuan</TableHead>
              <TableHead className="text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visibleItems.map((item) => (
              <TableRow key={item.submissionId}>
                <TableCell className="font-medium">
                  {item.businessName}
                </TableCell>
                <TableCell>{BUSINESS_TYPE_LABELS[item.businessType]}</TableCell>
                <TableCell>
                  {item.regencyName}
                  <div className="text-muted-foreground text-xs">
                    {item.districtName}
                  </div>
                </TableCell>
                <TableCell>
                  <time dateTime={item.submittedAt}>
                    {formatDateTime(item.submittedAt)}
                  </time>
                </TableCell>
                <TableCell>
                  <SubmissionTypeBadge type={item.submissionType} />
                </TableCell>
                <TableCell className="text-right">
                  <Button
                    aria-label={`Lihat detail pengajuan ${item.businessName}`}
                    nativeButton={false}
                    render={
                      <Link
                        href={`/admin/verifications/${item.submissionId}`}
                      />
                    }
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
