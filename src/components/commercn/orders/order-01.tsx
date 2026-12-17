"use client";

import {
  BadgeCheck,
  ExternalLink,
  MapPin,
  Package,
  ShieldCheck,
} from "lucide-react";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  OrderStatusBadge,
  SettlementStatusBadge,
} from "@/features/order/components/order-status-badge";
import {
  formatOrderDate,
  formatOrderDateTime,
  formatOrderRupiah,
  type OrderCardItem,
} from "@/features/order/utils/order-ui-utils";
import type { OrderStatus } from "@/generated/prisma/enums";

interface OrderOneProps {
  order: OrderCardItem;
}

const ESCROW_NOTES: Record<OrderStatus, string> = {
  pending_payment:
    "Dana ditahan aman di escrow hingga barang diterima. Kontak pemasok terbuka setelah pembayaran terkonfirmasi.",
  paid: "Dana ditahan di escrow. Koordinasikan pengambilan via WhatsApp lalu konfirmasi saat barang diterima.",
  disputed:
    "Dana ditahan sementara dan konfirmasi otomatis dihentikan hingga keputusan Admin ditetapkan.",
  completed: "Pelepasan dana ke pemasok telah berhasil dikonfirmasi.",
  refunded: "Dana telah dikembalikan ke peminta sesuai keputusan final Admin.",
  cancelled: "Pesanan dibatalkan sebelum pembayaran dikonfirmasi.",
};

const getScheduleMeta = (
  order: OrderCardItem,
): { label: string; value: string } => {
  if (order.status === "pending_payment") {
    return {
      label: "Batas pembayaran",
      value: formatOrderDateTime(order.paymentExpiresAt),
    };
  }

  if (order.status === "paid" && order.autoConfirmAt !== null) {
    return {
      label: "Konfirmasi otomatis",
      value: formatOrderDate(order.autoConfirmAt),
    };
  }

  if (order.status === "completed" && order.completedAt !== null) {
    return {
      label: "Tanggal selesai",
      value: formatOrderDate(order.completedAt),
    };
  }

  if (order.status === "disputed") {
    return { label: "Status sengketa", value: "Dalam tinjauan Admin" };
  }

  if (
    order.status === "refunded" &&
    order.settlement?.settledAt !== null &&
    order.settlement?.settledAt !== undefined
  ) {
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

export const OrderOne = ({ order }: OrderOneProps) => {
  const schedule = getScheduleMeta(order);
  const escrowNote = ESCROW_NOTES[order.status];
  const isPaidLocked = order.status === "paid" && order.settlement !== null;
  const detailHref = `/orders/${order.id}`;

  return (
    <Card className="w-full gap-4">
      <CardHeader className="gap-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <CardTitle className="font-mono text-sm font-semibold tracking-tight">
              <Link href={detailHref} className="hover:underline">
                {order.orderCode}
              </Link>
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

          <Link
            href={detailHref}
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            Lihat pesanan
          </Link>
        </div>

        <div className="bg-muted/70 border-border grid grid-cols-1 gap-3 rounded-lg border p-3.5 sm:grid-cols-3 sm:gap-4">
          <div className="space-y-1">
            <p className="text-muted-foreground text-xs">Status pesanan</p>
            <div className="flex flex-wrap items-center gap-1.5">
              <OrderStatusBadge status={order.status} />
              {order.settlement !== null ? (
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
                <Link href={detailHref} className="hover:underline">
                  {order.listingTitle}
                </Link>
              </h2>
              <p className="numeric text-muted-foreground text-sm">
                {order.quantity} {order.listingUnit} ×{" "}
                {formatOrderRupiah(order.unitPrice)} / {order.listingUnit}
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
              {formatOrderRupiah(order.totalAmount)}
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
            {order.counterpartyWhatsappUrl !== null ? (
              <a
                href={order.counterpartyWhatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                Hubungi pemasok
                <ExternalLink className="size-3.5" aria-hidden="true" />
              </a>
            ) : null}

            {order.status === "pending_payment" ? (
              <>
                <Link
                  href={detailHref}
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  Batalkan pesanan
                </Link>
                <Link
                  href={detailHref}
                  className={buttonVariants({ size: "sm" })}
                >
                  Lanjut ke pembayaran
                </Link>
              </>
            ) : null}

            {order.status === "paid" ? (
              <>
                {!isPaidLocked ? (
                  <Link
                    href={detailHref}
                    className={buttonVariants({ variant: "ghost", size: "sm" })}
                  >
                    Laporkan masalah
                  </Link>
                ) : null}
                <Link
                  href={detailHref}
                  className={buttonVariants({ size: "sm" })}
                >
                  Konfirmasi diterima
                </Link>
              </>
            ) : null}
          </div>
        </div>
      </CardContent>
    </Card>
  );
};
