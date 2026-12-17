"use client";

import { ChevronLeft, ChevronRight, Package } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import { OrderOne } from "@/components/commercn/orders/order-01";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { toast } from "@/components/ui/toast";
import { OrderDetailSheet } from "@/features/order/components/order-detail-sheet";
import { OrderDisputeSheet } from "@/features/order/components/order-dispute-sheet";
import type { OrderListItem, OrderStatus } from "@/features/order/dummy-orders";
import { cn } from "@/lib/utils";

type StatusFilter = "all" | OrderStatus;

const LOCAL_PAGE_SIZE = 5;
const AUTO_CONFIRM_MS = 7 * 24 * 60 * 60 * 1000;

const STATUS_TABS: readonly { value: StatusFilter; label: string }[] = [
  { value: "all", label: "Semua" },
  { value: "pending_payment", label: "Menunggu pembayaran" },
  { value: "paid", label: "Dibayar" },
  { value: "disputed", label: "Dilaporkan" },
  { value: "completed", label: "Selesai" },
  { value: "refunded", label: "Dikembalikan" },
  { value: "cancelled", label: "Dibatalkan" },
];

export interface OrdersPaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export const OrdersPageClient = ({
  initialOrders,
  pagination,
  initialStatusFilter = "all",
}: {
  initialOrders: OrderListItem[];
  pagination?: OrdersPaginationMeta;
  initialStatusFilter?: StatusFilter;
}) => {
  const router = useRouter();
  const [orders, setOrders] = useState(initialOrders);
  const [statusFilter, setStatusFilter] =
    useState<StatusFilter>(initialStatusFilter);
  const [page, setPage] = useState(1);
  const [detailOrderId, setDetailOrderId] = useState<string | null>(null);
  const [disputeOrderId, setDisputeOrderId] = useState<string | null>(null);

  const navigateOrders = (nextPage: number, nextStatus: StatusFilter) => {
    const params = new URLSearchParams();

    if (nextPage > 1) {
      params.set("page", String(nextPage));
    }

    if (nextStatus !== "all") {
      params.set("status", nextStatus);
    }

    const qs = params.toString();
    router.push(qs === "" ? "/orders" : `/orders?${qs}`);
  };

  const isServerPaginated = pagination !== undefined;

  const counts = useMemo(() => {
    const result: Record<StatusFilter, number> = {
      all: orders.length,
      pending_payment: 0,
      paid: 0,
      disputed: 0,
      completed: 0,
      refunded: 0,
      cancelled: 0,
    };

    for (const order of orders) {
      result[order.status] += 1;
    }

    if (isServerPaginated) {
      result.all = pagination.total;
      if (statusFilter !== "all") {
        result[statusFilter] = pagination.total;
      }
    }

    return result;
  }, [orders, isServerPaginated, pagination, statusFilter]);

  const visibleOrders = useMemo(
    () =>
      statusFilter === "all"
        ? orders
        : orders.filter((order) => order.status === statusFilter),
    [orders, statusFilter],
  );

  const totalPages = isServerPaginated
    ? Math.max(1, pagination.totalPages)
    : Math.max(1, Math.ceil(visibleOrders.length / LOCAL_PAGE_SIZE));
  const safePage = isServerPaginated
    ? pagination.page
    : Math.min(page, totalPages);
  const start = isServerPaginated
    ? (pagination.page - 1) * pagination.limit
    : (safePage - 1) * LOCAL_PAGE_SIZE;
  const pageItems = isServerPaginated
    ? orders
    : visibleOrders.slice(start, start + LOCAL_PAGE_SIZE);
  const totalItems = isServerPaginated
    ? pagination.total
    : visibleOrders.length;
  const isOutOfRangePage =
    isServerPaginated &&
    pagination.total > 0 &&
    pagination.page > pagination.totalPages;

  const updateOrder = (
    id: string,
    updater: (item: OrderListItem) => OrderListItem,
  ) => {
    setOrders((prev) =>
      prev.map((item) => (item.id === id ? updater(item) : item)),
    );
  };

  const handlePay = (target: OrderListItem) => {
    updateOrder(target.id, (item) => ({
      ...item,
      status: "paid",
      autoConfirmAt: new Date(Date.now() + AUTO_CONFIRM_MS).toISOString(),
      supplierWhatsapp: item.supplierWhatsapp ?? "081290001122",
    }));
    toast.add({
      title: "Pembayaran dikonfirmasi",
      description: `Dana ${target.orderCode} tertahan di escrow dan kontak pemasok terbuka.`,
      type: "success",
    });
  };

  const handleCancel = (target: OrderListItem) => {
    updateOrder(target.id, (item) => ({
      ...item,
      status: "cancelled",
      cancelledAt: new Date().toISOString(),
      cancelReason: "Dibatalkan secara manual oleh peminta.",
      supplierWhatsapp: undefined,
    }));
    toast.add({
      title: "Pesanan dibatalkan",
      description: `${target.orderCode} dibatalkan dan stok barang dikembalikan.`,
      type: "info",
    });
  };

  const handleConfirmReceipt = (target: OrderListItem) => {
    const now = new Date().toISOString();

    updateOrder(target.id, (item) => ({
      ...item,
      status: "completed",
      completedAt: now,
      settlement: { type: "payout", status: "succeeded", settledAt: now },
    }));
    toast.add({
      title: "Barang dikonfirmasi diterima",
      description: `Dana ${target.orderCode} dilepas ke ${target.supplierName}.`,
      type: "success",
    });
  };

  const handleSubmitDispute = (target: OrderListItem, reason: string) => {
    updateOrder(target.id, (item) => ({
      ...item,
      status: "disputed",
      autoConfirmAt: undefined,
      dispute: { reason, createdAt: new Date().toISOString() },
    }));
    setDisputeOrderId(null);
    toast.add({
      title: "Laporan masalah dikirim",
      description: `Dana ${target.orderCode} ditahan sementara hingga keputusan Admin.`,
      type: "info",
    });
  };

  const detailOrder = orders.find((item) => item.id === detailOrderId) ?? null;
  const disputeOrder =
    orders.find((item) => item.id === disputeOrderId) ?? null;

  return (
    <div className="mx-auto w-full max-w-7xl px-4 pt-4 pb-28 md:px-6 md:pt-8 md:pb-12">
      <div className="space-y-6">
        <div className="space-y-1">
          <h1 className="text-foreground text-2xl font-semibold tracking-tight">
            Pesanan saya
          </h1>
          <p className="text-muted-foreground text-sm">
            Pantau pembayaran escrow, konfirmasi penerimaan barang, dan riwayat
            transaksi Anda.
          </p>
        </div>

        <nav
          aria-label="Filter status pesanan"
          className="border-border -mx-4 flex items-center gap-1 overflow-x-auto border-b px-4 md:mx-0 md:px-0"
        >
          {STATUS_TABS.map((tab) => {
            const isActive = statusFilter === tab.value;

            return (
              <button
                key={tab.value}
                type="button"
                aria-pressed={isActive}
                onClick={() => {
                  setStatusFilter(tab.value);
                  setPage(1);
                  if (isServerPaginated) {
                    navigateOrders(1, tab.value);
                  }
                }}
                className={cn(
                  "relative shrink-0 px-3 py-2.5 text-sm font-medium whitespace-nowrap transition-colors",
                  isActive
                    ? "text-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {tab.label}
                {!isServerPaginated ? (
                  <span className="numeric text-muted-foreground ml-1.5 text-xs">
                    ({counts[tab.value]})
                  </span>
                ) : null}
                {isActive ? (
                  <span
                    aria-hidden="true"
                    className="bg-primary absolute inset-x-0 bottom-0 h-0.5 rounded-full"
                  />
                ) : null}
              </button>
            );
          })}
        </nav>

        {pageItems.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-14 text-center">
              <div className="bg-muted mb-3 flex size-12 items-center justify-center rounded-full">
                <Package
                  className="text-muted-foreground size-6"
                  aria-hidden="true"
                />
              </div>
              <h2 className="text-base font-medium">
                {isOutOfRangePage
                  ? "Halaman pesanan tidak ditemukan"
                  : statusFilter === "all"
                    ? "Belum ada riwayat pesanan"
                    : "Tidak ada pesanan pada status ini"}
              </h2>
              <p className="text-muted-foreground mt-1 max-w-sm text-sm">
                {isOutOfRangePage
                  ? "Halaman yang diminta melebihi total halaman yang tersedia."
                  : statusFilter === "all"
                    ? "Pesanan berbayar yang Anda buat dari katalog material akan tampil di sini."
                    : "Pilih tab status lain untuk melihat pesanan Anda."}
              </p>
              {isOutOfRangePage ? (
                <Button
                  type="button"
                  variant="outline"
                  className="mt-5"
                  onClick={() => {
                    if (isServerPaginated) {
                      navigateOrders(pagination.totalPages, statusFilter);
                    }
                  }}
                >
                  Ke halaman terakhir
                </Button>
              ) : statusFilter === "all" ? (
                <Link
                  href="/"
                  className={buttonVariants({ className: "mt-5" })}
                >
                  Jelajahi katalog material
                </Link>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  className="mt-5"
                  onClick={() => {
                    setStatusFilter("all");
                    setPage(1);
                    if (isServerPaginated) {
                      navigateOrders(1, "all");
                    }
                  }}
                >
                  Tampilkan semua pesanan
                </Button>
              )}
            </CardContent>
          </Card>
        ) : (
          <ul className="space-y-4">
            {pageItems.map((order) => (
              <li key={order.id}>
                <OrderOne
                  order={order}
                  onPay={handlePay}
                  onCancel={handleCancel}
                  onConfirmReceipt={handleConfirmReceipt}
                  onReportIssue={(selected) => {
                    setDisputeOrderId(selected.id);
                  }}
                  onViewDetail={(selected) => {
                    setDetailOrderId(selected.id);
                  }}
                />
              </li>
            ))}
          </ul>
        )}

        {totalPages > 1 ? (
          <div className="border-border flex flex-col items-center justify-between gap-3 border-t pt-4 sm:flex-row">
            <p className="numeric text-muted-foreground text-sm">
              Menampilkan {totalItems === 0 ? 0 : start + 1}?
              {Math.min(start + pageItems.length, totalItems)} dari {totalItems}{" "}
              pesanan
            </p>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={safePage <= 1}
                onClick={() => {
                  const nextPage = Math.max(1, safePage - 1);
                  if (isServerPaginated) {
                    navigateOrders(nextPage, statusFilter);
                    return;
                  }
                  setPage(nextPage);
                }}
              >
                <ChevronLeft className="size-4" aria-hidden="true" />
                Sebelumnya
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={safePage >= totalPages}
                onClick={() => {
                  const nextPage = Math.min(totalPages, safePage + 1);
                  if (isServerPaginated) {
                    navigateOrders(nextPage, statusFilter);
                    return;
                  }
                  setPage(nextPage);
                }}
              >
                Berikutnya
                <ChevronRight className="size-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
        ) : null}
      </div>

      <OrderDetailSheet
        order={detailOrder}
        onOpenChange={(open) => {
          if (!open) {
            setDetailOrderId(null);
          }
        }}
      />

      <OrderDisputeSheet
        order={disputeOrder}
        onOpenChange={(open) => {
          if (!open) {
            setDisputeOrderId(null);
          }
        }}
        onSubmitDispute={handleSubmitDispute}
      />
    </div>
  );
};
