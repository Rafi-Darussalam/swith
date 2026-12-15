"use client";

import { Package } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { toast } from "@/components/ui/toast";
import { FreeRequestCard } from "@/features/free-request/components/free-request-card";
import { FreeRequestDetailSheet } from "@/features/free-request/components/free-request-detail-sheet";
import {
  FREE_REQUEST_EXPIRY_DAYS,
  type FreeRequestItem,
  type FreeRequestStatus,
  MAX_PENDING_FREE_REQUESTS,
  REAPPLY_COOLDOWN_MINUTES,
} from "@/features/free-request/dummy-free-requests";
import { cn } from "@/lib/utils";

type StatusFilter = "all" | FreeRequestStatus;

const STATUS_TABS: readonly { value: StatusFilter; label: string }[] = [
  { value: "all", label: "Semua" },
  { value: "pending", label: "Menunggu" },
  { value: "approved", label: "Disetujui" },
  { value: "rejected", label: "Ditolak" },
  { value: "expired", label: "Kedaluwarsa" },
  { value: "cancelled", label: "Dibatalkan" },
  { value: "cancelled_by_supplier", label: "Dibatalkan Pemasok" },
];

const QUOTA_SLOTS = Array.from(
  { length: MAX_PENDING_FREE_REQUESTS },
  (_, index) => index,
);

export const FreeRequestsPageClient = ({
  initialRequests,
}: {
  initialRequests: FreeRequestItem[];
}) => {
  const [requests, setRequests] = useState(initialRequests);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [detailRequestId, setDetailRequestId] = useState<string | null>(null);

  const counts = useMemo(() => {
    const result: Record<StatusFilter, number> = {
      all: requests.length,
      pending: 0,
      approved: 0,
      rejected: 0,
      expired: 0,
      cancelled: 0,
      cancelled_by_supplier: 0,
    };

    for (const item of requests) {
      result[item.status] += 1;
    }

    return result;
  }, [requests]);

  const visibleRequests = useMemo(
    () =>
      statusFilter === "all"
        ? requests
        : requests.filter((item) => item.status === statusFilter),
    [requests, statusFilter],
  );

  const pendingCount = counts.pending;
  const detailRequest =
    requests.find((item) => item.id === detailRequestId) ?? null;

  const handleCancelRequest = (target: FreeRequestItem) => {
    if (target.status !== "pending") {
      return;
    }

    const now = new Date().toISOString();

    setRequests((prev) =>
      prev.map((item) =>
        item.id === target.id
          ? {
              ...item,
              status: "cancelled",
              cancelledAt: now,
              supplierWhatsapp: undefined,
            }
          : item,
      ),
    );

    toast.add({
      title: "Permintaan dibatalkan",
      description: `Jatah permintaan dikembalikan. Pengajuan ulang untuk ${target.listingTitle} tersedia setelah ${REAPPLY_COOLDOWN_MINUTES} menit.`,
      type: "info",
    });
  };

  return (
    <div className="mx-auto w-full max-w-7xl px-4 pt-4 pb-28 md:px-6 md:pt-8 md:pb-12">
      <div className="space-y-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div className="space-y-1">
            <h1 className="text-foreground text-2xl font-semibold tracking-tight">
              Permintaan saya
            </h1>
            <p className="text-muted-foreground text-sm">
              Pantau status pengajuan barang gratis dan hubungi pemasok setelah
              permintaan disetujui.
            </p>
          </div>

          <div className="border-border bg-card w-full shrink-0 space-y-2 rounded-xl border px-4 py-3 md:w-72">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-muted-foreground font-medium">
                Kuota aktif
              </span>
              <span className="numeric text-foreground font-semibold">
                {pendingCount} / {MAX_PENDING_FREE_REQUESTS} menunggu
              </span>
            </div>
            <div
              role="progressbar"
              aria-label="Kuota permintaan menunggu"
              aria-valuemin={0}
              aria-valuemax={MAX_PENDING_FREE_REQUESTS}
              aria-valuenow={pendingCount}
              className="grid grid-cols-5 gap-1.5"
            >
              {QUOTA_SLOTS.map((slot) => (
                <span
                  key={slot}
                  className={cn(
                    "h-1.5 rounded-full transition-colors",
                    slot < pendingCount ? "bg-primary" : "bg-border",
                  )}
                />
              ))}
            </div>
            <p className="text-muted-foreground text-xs">
              Kedaluwarsa otomatis dalam {FREE_REQUEST_EXPIRY_DAYS} hari
            </p>
          </div>
        </div>

        <nav
          aria-label="Filter status permintaan"
          className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0"
        >
          {STATUS_TABS.map((tab) => {
            const active = statusFilter === tab.value;

            return (
              <button
                key={tab.value}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setStatusFilter(tab.value);
                }}
                className={cn(
                  "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium transition-colors",
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                <span>{tab.label}</span>
                <span
                  className={cn(
                    "numeric inline-flex min-w-5 items-center justify-center rounded-full px-1.5 text-xs",
                    active
                      ? "bg-primary-foreground/20 text-primary-foreground"
                      : "bg-muted text-muted-foreground",
                  )}
                >
                  {counts[tab.value]}
                </span>
              </button>
            );
          })}
        </nav>

        {visibleRequests.length === 0 ? (
          <Card className="shadow-none">
            <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
              <div className="bg-muted flex size-11 items-center justify-center rounded-full">
                <Package
                  className="text-muted-foreground size-5"
                  aria-hidden="true"
                />
              </div>
              <div className="space-y-1">
                <p className="text-foreground text-sm font-medium">
                  {requests.length === 0
                    ? "Anda belum mengajukan permintaan"
                    : "Belum ada permintaan pada status ini"}
                </p>
                <p className="text-muted-foreground max-w-sm text-xs">
                  Jelajahi katalog material surplus gratis dan ajukan permintaan
                  sesuai kebutuhan produksi Anda.
                </p>
              </div>
              <Link
                href="/"
                className={cn(buttonVariants({ variant: "default" }), "mt-1")}
              >
                Jelajahi barang gratis
              </Link>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
            {visibleRequests.map((item) => (
              <FreeRequestCard
                key={item.id}
                request={item}
                onViewDetail={(target) => {
                  setDetailRequestId(target.id);
                }}
                onCancel={handleCancelRequest}
              />
            ))}
          </div>
        )}
      </div>

      <FreeRequestDetailSheet
        request={detailRequest}
        onOpenChange={(open) => {
          if (!open) {
            setDetailRequestId(null);
          }
        }}
        onCancelRequest={handleCancelRequest}
      />
    </div>
  );
};
