"use client";

import { ChevronLeft, ChevronRight, Package } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

import { OrderOne } from "@/components/commercn/orders/order-01";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { OrderCardItem } from "@/features/order/utils/order-ui-utils";
import type { OrderStatus } from "@/generated/prisma/enums";
import { cn } from "@/lib/utils";

type StatusFilter = "all" | OrderStatus;

const PAGE_SIZE = 5;

const STATUS_TABS: readonly { value: StatusFilter; label: string }[] = [
  { value: "all", label: "Semua" },
  { value: "pending_payment", label: "Menunggu pembayaran" },
  { value: "paid", label: "Dibayar" },
  { value: "disputed", label: "Dilaporkan" },
  { value: "completed", label: "Selesai" },
  { value: "refunded", label: "Dikembalikan" },
  { value: "cancelled", label: "Dibatalkan" },
];

export const OrdersPageClient = ({
  initialOrders,
}: {
  initialOrders: OrderCardItem[];
}) => {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [page, setPage] = useState(1);

  const counts = useMemo(() => {
    const result: Record<StatusFilter, number> = {
      all: initialOrders.length,
      pending_payment: 0,
      paid: 0,
      disputed: 0,
      completed: 0,
      refunded: 0,
      cancelled: 0,
    };

    for (const order of initialOrders) {
      result[order.status] += 1;
    }

    return result;
  }, [initialOrders]);

  const visibleOrders = useMemo(
    () =>
      statusFilter === "all"
        ? initialOrders
        : initialOrders.filter((order) => order.status === statusFilter),
    [initialOrders, statusFilter],
  );

  const totalPages = Math.max(1, Math.ceil(visibleOrders.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * PAGE_SIZE;
  const pageItems = visibleOrders.slice(start, start + PAGE_SIZE);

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
                }}
                className={cn(
                  "relative shrink-0 px-3 py-2.5 text-sm font-medium whitespace-nowrap transition-colors",
                  isActive
                    ? "text-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {tab.label}
                <span className="numeric text-muted-foreground ml-1.5 text-xs">
                  ({counts[tab.value]})
                </span>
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
                {statusFilter === "all"
                  ? "Belum ada riwayat pesanan"
                  : "Tidak ada pesanan pada status ini"}
              </h2>
              <p className="text-muted-foreground mt-1 max-w-sm text-sm">
                {statusFilter === "all"
                  ? "Pesanan berbayar yang Anda buat dari katalog material akan tampil di sini."
                  : "Pilih tab status lain untuk melihat pesanan Anda."}
              </p>
              {statusFilter === "all" ? (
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
                <OrderOne order={order} />
              </li>
            ))}
          </ul>
        )}

        {visibleOrders.length > PAGE_SIZE ? (
          <div className="border-border flex flex-col items-center justify-between gap-3 border-t pt-4 sm:flex-row">
            <p className="numeric text-muted-foreground text-sm">
              Menampilkan {start + 1}–
              {Math.min(start + PAGE_SIZE, visibleOrders.length)} dari{" "}
              {visibleOrders.length} pesanan
            </p>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={safePage <= 1}
                onClick={() => {
                  setPage((prev) => Math.max(1, prev - 1));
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
                  setPage((prev) => Math.min(totalPages, prev + 1));
                }}
              >
                Berikutnya
                <ChevronRight className="size-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
};
