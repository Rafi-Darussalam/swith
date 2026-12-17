"use client";

import {
  BadgeCheck,
  ExternalLink,
  MapPin,
  Package,
  ShieldCheck,
} from "lucide-react";

import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  OrderStatusBadge,
  SettlementStatusBadge,
} from "@/features/order/components/order-status-badge";
import {
  buildSupplierWhatsAppUrl,
  canViewSupplierContact,
  formatOrderDate,
  formatOrderDateTime,
  formatRupiah,
  type OrderListItem,
  type OrderStatus,
} from "@/features/order/dummy-orders";

interface OrderOneProps {
  order: OrderListItem;
  onPay?: (order: OrderListItem) => void;
  onCancel?: (order: OrderListItem) => void;
  onConfirmReceipt?: (order: OrderListItem) => void;
  onReportIssue?: (order: OrderListItem) => void;
  onViewDetail: (order: OrderListItem) => void;
}

const ESCROW_NOTES: Record<OrderStatus, string> = {
  pending_payment:
    "Dana ditahan aman di escrow hingga barang diterima. Kontak pemasok terbuka setelah dibayar.",
  paid: "Dana ditahan di escrow. Koordinasikan pengambilan via WhatsApp lalu konfirmasi saat diterima.",
  disputed:
    "Dana ditahan sementara dan konfirmasi otomatis dihentikan hingga keputusan Admin ditetapkan.",
  completed: "Pelepasan dana ke pemasok telah berhasil dikonfirmasi.",
  refunded: "Dana telah dikembalikan ke peminta sesuai keputusan final Admin.",
  cancelled: "Pesanan dibatalkan sebelum pembayaran dikonfirmasi.",
};

const getScheduleMeta = (
  order: OrderListItem,
): { label: string; value: string } => {
  if (order.status === "pending_payment") {
    return {
      label: "Batas pembayaran",
      value: formatOrderDateTime(order.paymentExpiresAt),
    };
  }

  if (order.status === "paid" && order.autoConfirmAt) {
    return {
      label: "Konfirmasi otomatis",
      value: formatOrderDate(order.autoConfirmAt),
    };
  }

  if (order.status === "completed" && order.completedAt) {
    return {
      label: "Tanggal selesai",
      value: formatOrderDate(order.completedAt),
    };
  }

  if (order.status === "disputed") {
    return { label: "Status sengketa", value: "Dalam tinjauan Admin" };
  }

  if (order.status === "refunded" && order.settlement?.settledAt) {
    return {
      label: "Dana dikembalikan",
      value: formatOrderDate(order.settlement.settledAt),
    };
  }

  return {
    label: "Tanggal dibatalkan",
    value: formatOrderDate(order.cancelledAt ?? order.createdAt),
  };
};

export const OrderOne = ({
  order,
  onPay,
  onCancel,
  onConfirmReceipt,
  onReportIssue,
  onViewDetail,
}: OrderOneProps) => {
  const schedule = getScheduleMeta(order);
  const escrowNote =
    order.status === "cancelled" && order.cancelReason
      ? order.cancelReason
      : ESCROW_NOTES[order.status];
  const whatsappUrl = canViewSupplierContact(order.status)
    ? (order.supplierWhatsappUrl ??
      (order.supplierWhatsapp
        ? buildSupplierWhatsAppUrl(
            order.supplierWhatsapp,
            order.orderCode,
            order.listingTitle,
          )
        : null))
    : null;
  const isPaidLocked = order.status === "paid" && Boolean(order.settlement);

  return (
    <Card className="w-full gap-4">
      <CardHeader className="gap-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <CardTitle className="font-mono text-sm font-semibold tracking-tight">
              {order.orderCode}
            </CardTitle>
            <span aria-hidden="true" className="text-border">
              •
            </span>
            <span className="text-foreground text-sm font-medium">
              {order.supplierName}
            </span>
            {order.supplierVerified ? (
              <span className="text-primary inline-flex items-center gap-1 text-xs font-medium">
                <BadgeCheck className="size-3.5" aria-hidden="true" />
                Terverifikasi
              </span>
            ) : null}
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              onViewDetail(order);
            }}
          >
            Lihat pesanan
          </Button>
        </div>

        <div className="bg-muted/70 border-border grid grid-cols-1 gap-3 rounded-lg border p-3.5 sm:grid-cols-3 sm:gap-4">
          <div className="space-y-1">
            <p className="text-muted-foreground text-xs">Status pesanan</p>
            <div className="flex flex-wrap items-center gap-1.5">
              <OrderStatusBadge status={order.status} />
              {order.settlement ? (
                <SettlementStatusBadge settlement={order.settlement} />
              ) : null}
            </div>
          </div>

          <div className="space-y-1">
            <p className="text-muted-foreground text-xs">Tanggal pesanan</p>
            <p className="numeric text-foreground text-sm font-medium">
              {formatOrderDateTime(order.createdAt)}
            </p>
          </div>

          <div className="space-y-1">
            <p className="text-muted-foreground text-xs">{schedule.label}</p>
            <p className="numeric text-foreground text-sm font-medium">
              {schedule.value}
            </p>
          </div>
        </div>
      </CardHeader>

      <CardContent className="gap-4">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3.5">
            <div className="bg-muted border-border flex size-14 shrink-0 items-center justify-center rounded-lg border">
              <Package
                className="text-muted-foreground size-5"
                aria-hidden="true"
              />
            </div>

            <div className="min-w-0 space-y-1">
              <h2 className="text-foreground text-base leading-snug font-semibold">
                {order.listingTitle}
              </h2>
              <p className="numeric text-muted-foreground text-sm">
                {order.quantity} {order.listingUnit} ×{" "}
                {formatRupiah(order.unitPrice)} / {order.listingUnit}
              </p>
              <p className="text-muted-foreground flex items-center gap-1 text-xs">
                <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
                <span>{order.supplierLocation}</span>
              </p>
            </div>
          </div>

          <div className="flex items-baseline justify-between border-t pt-3 sm:block sm:border-t-0 sm:pt-0 sm:text-right">
            <p className="text-muted-foreground text-xs">Total pembayaran</p>
            <p className="numeric text-foreground text-lg font-semibold">
              {formatRupiah(order.totalAmount)}
            </p>
          </div>
        </div>

        <div className="border-border flex flex-col gap-3 border-t pt-4 lg:flex-row lg:items-center lg:justify-between">
          <p className="text-muted-foreground flex items-start gap-2 text-xs leading-relaxed">
            <ShieldCheck
              className="text-primary mt-0.5 size-4 shrink-0"
              aria-hidden="true"
            />
            <span>{escrowNote}</span>
          </p>

          <div className="flex flex-wrap items-center gap-2 lg:justify-end">
            {whatsappUrl ? (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                Hubungi pemasok
                <ExternalLink className="size-3.5" aria-hidden="true" />
              </a>
            ) : null}

            {order.status === "pending_payment" && onCancel && onPay ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    onCancel(order);
                  }}
                >
                  Batalkan pesanan
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    onPay(order);
                  }}
                >
                  Lanjut ke pembayaran
                </Button>
              </>
            ) : null}

            {order.status === "paid" && (onReportIssue || onConfirmReceipt) ? (
              <>
                {onReportIssue ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={isPaidLocked}
                    onClick={() => {
                      onReportIssue(order);
                    }}
                  >
                    Laporkan masalah
                  </Button>
                ) : null}
                {onConfirmReceipt ? (
                  <Button
                    type="button"
                    size="sm"
                    disabled={isPaidLocked}
                    onClick={() => {
                      onConfirmReceipt(order);
                    }}
                  >
                    Konfirmasi diterima
                  </Button>
                ) : null}
              </>
            ) : null}
          </div>
        </div>
      </CardContent>
    </Card>
  );
};
