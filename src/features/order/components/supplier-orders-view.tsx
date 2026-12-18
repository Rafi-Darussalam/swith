import { ChevronLeft, ChevronRight, ExternalLink, Package } from "lucide-react";
import Link from "next/link";

import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  formatOrderDateTime,
  formatOrderRupiah,
} from "@/features/order/utils/order-ui-utils";
import type { OrderStatus } from "@/generated/prisma/enums";
import type {
  PaginatedResult,
  SupplierOrderListItem,
} from "@/modules/order/order-schema";
import { cn } from "@/lib/utils";

import {
  getDisputeDecisionLabel,
  OrderStatusBadge,
  SettlementStatusBadge,
} from "./order-status-badge";

interface SupplierOrdersViewProps {
  orders: SupplierOrderListItem[];
  meta: PaginatedResult<SupplierOrderListItem>["meta"];
  activeStatus?: OrderStatus;
}

const SUPPLIER_STATUS_FILTERS: readonly {
  value: "all" | OrderStatus;
  label: string;
}[] = [
  { value: "all", label: "Semua" },
  { value: "pending_payment", label: "Menunggu pembayaran" },
  { value: "paid", label: "Dibayar" },
  { value: "completed", label: "Selesai" },
  { value: "disputed", label: "Dilaporkan" },
  { value: "refunded", label: "Dikembalikan" },
  { value: "cancelled", label: "Dibatalkan" },
];

const buildSupplierOrdersHref = (params: {
  page: number;
  status?: OrderStatus;
}) => {
  const query = new URLSearchParams();

  if (params.page > 1) {
    query.set("page", String(params.page));
  }

  if (params.status !== undefined) {
    query.set("status", params.status);
  }

  const serialized = query.toString();

  return serialized === ""
    ? "/supplier/orders"
    : `/supplier/orders?${serialized}`;
};

export const SupplierOrdersView = ({
  orders,
  meta,
  activeStatus,
}: SupplierOrdersViewProps) => {
  const hasPrev = meta.page > 1;
  const hasNext = meta.totalPages > 0 && meta.page < meta.totalPages;
  const startItem = meta.total === 0 ? 0 : (meta.page - 1) * meta.limit + 1;
  const endItem = Math.min(meta.page * meta.limit, meta.total);

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Pesanan Masuk
          </h1>
          <p className="text-muted-foreground text-sm">
            Pantau pesanan berbayar untuk barang Anda dan koordinasikan
            pengambilan setelah pembayaran terkonfirmasi.
          </p>
        </div>
        <Link
          href="/supplier/listings"
          className="text-primary text-sm font-medium hover:underline"
        >
          Kelola Postingan
        </Link>
      </div>

      <nav
        aria-label="Filter status pesanan masuk"
        className="border-border -mx-4 flex items-center gap-1 overflow-x-auto border-b px-4 md:mx-0 md:px-0"
      >
        {SUPPLIER_STATUS_FILTERS.map((tab) => {
          const isActive =
            tab.value === "all"
              ? activeStatus === undefined
              : activeStatus === tab.value;

          return (
            <Link
              key={tab.value}
              href={buildSupplierOrdersHref({
                page: 1,
                status: tab.value === "all" ? undefined : tab.value,
              })}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "relative shrink-0 px-3 py-2.5 text-sm font-medium whitespace-nowrap transition-colors",
                isActive
                  ? "text-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {tab.label}
              {isActive ? (
                <span
                  aria-hidden="true"
                  className="bg-primary absolute inset-x-0 bottom-0 h-0.5 rounded-full"
                />
              ) : null}
            </Link>
          );
        })}
      </nav>

      {orders.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <div className="bg-muted mb-3 flex size-12 items-center justify-center rounded-full">
              <Package
                className="text-muted-foreground size-6"
                aria-hidden="true"
              />
            </div>
            <h2 className="text-base font-medium">
              {activeStatus === undefined
                ? "Belum ada pesanan masuk"
                : "Tidak ada pesanan masuk pada status ini"}
            </h2>
            <p className="text-muted-foreground mt-1 max-w-sm text-sm">
              {activeStatus === undefined
                ? "Pesanan berbayar dari Peminta untuk barang yang Anda posting akan muncul di sini."
                : "Pilih status lain atau kembali ke semua pesanan masuk."}
            </p>
            {activeStatus === undefined ? (
              <Link
                href="/supplier/listings"
                className={buttonVariants({
                  variant: "outline",
                  className: "mt-4",
                })}
              >
                Kelola Postingan Barang
              </Link>
            ) : (
              <Link
                href="/supplier/orders"
                className={buttonVariants({
                  variant: "outline",
                  className: "mt-4",
                })}
              >
                Tampilkan Semua Pesanan
              </Link>
            )}
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="grid gap-4">
            {orders.map((order) => (
              <Card key={order.id}>
                <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 space-y-0">
                  <div className="space-y-1">
                    <CardTitle className="text-base">
                      <Link
                        href={`/orders/${order.id}`}
                        className="hover:underline"
                      >
                        {order.listingTitleSnapshot}
                      </Link>
                    </CardTitle>
                    <p className="text-muted-foreground text-xs">
                      Kode Pesanan:{" "}
                      <span className="font-mono font-medium">
                        {order.orderCode}
                      </span>{" "}
                      &bull;{" "}
                      <span className="numeric">
                        {formatOrderDateTime(order.createdAt)}
                      </span>
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <OrderStatusBadge status={order.status} />
                    {order.settlementStatus !== null ? (
                      <SettlementStatusBadge status={order.settlementStatus} />
                    ) : null}
                  </div>
                </CardHeader>

                <CardContent className="space-y-4">
                  <div className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
                    <div>
                      <p className="text-muted-foreground text-xs">Kuantitas</p>
                      <p className="numeric font-medium">
                        {order.quantity} {order.listingUnitSnapshot}
                      </p>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-xs">
                        Harga Satuan
                      </p>
                      <p className="numeric font-medium">
                        {formatOrderRupiah(order.unitPriceSnapshot)} /{" "}
                        {order.listingUnitSnapshot}
                      </p>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-xs">
                        Total Pembayaran
                      </p>
                      <p className="numeric font-semibold">
                        {formatOrderRupiah(order.totalAmount)}
                      </p>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-xs">Peminta</p>
                      <p className="font-medium">
                        {order.requesterNameSnapshot}
                      </p>
                      <p className="text-muted-foreground text-xs">
                        {order.requesterTypeSnapshot} &bull;{" "}
                        {order.requesterDistrictNameSnapshot},{" "}
                        {order.requesterRegencyNameSnapshot}
                      </p>
                    </div>
                  </div>

                  {order.disputeDecision !== null ? (
                    <div className="bg-muted/50 rounded-md p-3 text-sm">
                      <p className="font-medium">
                        Keputusan Sengketa:{" "}
                        {getDisputeDecisionLabel(order.disputeDecision)}
                      </p>
                      {order.disputeDecisionNote !== null ? (
                        <p className="text-muted-foreground mt-1">
                          {order.disputeDecisionNote}
                        </p>
                      ) : null}
                    </div>
                  ) : null}

                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/orders/${order.id}`}
                      className={buttonVariants({
                        size: "sm",
                        variant: "outline",
                      })}
                    >
                      Lihat Detail
                    </Link>
                    {order.counterpartyWhatsappUrl !== null ? (
                      <a
                        href={order.counterpartyWhatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={buttonVariants({
                          size: "sm",
                          variant: "default",
                        })}
                      >
                        <span>Hubungi Peminta via WhatsApp</span>
                        <ExternalLink className="size-3.5" aria-hidden="true" />
                      </a>
                    ) : (
                      <span className="text-muted-foreground text-xs">
                        Kontak WhatsApp tersedia setelah pembayaran
                        terkonfirmasi.
                      </span>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          <div className="border-border flex flex-col items-center justify-between gap-3 border-t pt-4 sm:flex-row">
            <p className="numeric text-muted-foreground text-sm">
              Menampilkan {startItem}–{endItem} dari {meta.total} pesanan
              (Halaman {meta.page} dari {Math.max(1, meta.totalPages)})
            </p>
            <div className="flex items-center gap-2">
              {hasPrev ? (
                <Link
                  href={buildSupplierOrdersHref({
                    page: meta.page - 1,
                    status: activeStatus,
                  })}
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  <ChevronLeft className="size-4" aria-hidden="true" />
                  <span>Sebelumnya</span>
                </Link>
              ) : (
                <Button type="button" variant="outline" size="sm" disabled>
                  <ChevronLeft className="size-4" aria-hidden="true" />
                  <span>Sebelumnya</span>
                </Button>
              )}

              {hasNext ? (
                <Link
                  href={buildSupplierOrdersHref({
                    page: meta.page + 1,
                    status: activeStatus,
                  })}
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  <span>Berikutnya</span>
                  <ChevronRight className="size-4" aria-hidden="true" />
                </Link>
              ) : (
                <Button type="button" variant="outline" size="sm" disabled>
                  <span>Berikutnya</span>
                  <ChevronRight className="size-4" aria-hidden="true" />
                </Button>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
};
