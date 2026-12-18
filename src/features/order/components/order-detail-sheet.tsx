"use client";

import { ExternalLink } from "lucide-react";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  getDisputeDecisionLabel,
  OrderStatusBadge,
  SettlementStatusBadge,
} from "@/features/order/components/order-status-badge";
import {
  formatOrderDateTime,
  formatOrderRupiah,
  type OrderCardItem,
} from "@/features/order/utils/order-ui-utils";
import { cn } from "@/lib/utils";

interface OrderDetailSheetProps {
  order: OrderCardItem | null;
  onOpenChange: (open: boolean) => void;
}

export const OrderDetailSheet = ({
  order,
  onOpenChange,
}: OrderDetailSheetProps) => {
  if (order === null) {
    return (
      <Sheet open={false} onOpenChange={onOpenChange}>
        <SheetContent side="right" />
      </Sheet>
    );
  }

  return (
    <Sheet open onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader className="border-border border-b pb-4">
          <SheetTitle className="font-mono text-base font-semibold">
            {order.orderCode}
          </SheetTitle>
          <SheetDescription>
            Dibuat {formatOrderDateTime(order.createdAt)}
          </SheetDescription>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <OrderStatusBadge status={order.status} />
            {order.settlement !== null ? (
              <SettlementStatusBadge settlement={order.settlement} />
            ) : null}
          </div>
        </SheetHeader>

        <div className="flex flex-col gap-5 px-4 py-2 text-sm">
          <div className="border-border space-y-2 rounded-lg border p-3.5">
            <p className="font-semibold">{order.listingTitle}</p>
            <p className="text-muted-foreground text-xs">
              {order.supplierName} · {order.supplierLocation}
            </p>
            <Separator />
            <div className="flex justify-between">
              <span className="text-muted-foreground">Jumlah</span>
              <span className="numeric font-medium">
                {order.quantity} {order.listingUnit}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Harga terkunci</span>
              <span className="numeric font-medium">
                {formatOrderRupiah(order.unitPrice)} / {order.listingUnit}
              </span>
            </div>
            <div className="flex justify-between pt-1 font-semibold">
              <span>Total pembayaran</span>
              <span className="numeric text-base">
                {formatOrderRupiah(order.totalAmount)}
              </span>
            </div>
          </div>

          {order.counterpartyWhatsappUrl !== null ? (
            <a
              href={order.counterpartyWhatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(
                buttonVariants({ variant: "outline", size: "sm" }),
                "w-full",
              )}
            >
              Hubungi pemasok via WhatsApp
              <ExternalLink className="size-3.5" aria-hidden="true" />
            </a>
          ) : (
            <p className="bg-muted text-muted-foreground rounded-lg p-3 text-xs">
              Kontak WhatsApp pemasok hanya tersedia setelah status pesanan
              menjadi Dibayar.
            </p>
          )}

          {order.disputeDecision !== null ? (
            <div className="border-border space-y-1.5 rounded-lg border p-3.5">
              <p className="text-muted-foreground text-xs font-medium">
                Keputusan sengketa
              </p>
              <p className="font-medium">
                {getDisputeDecisionLabel(order.disputeDecision)}
              </p>
            </div>
          ) : null}

          <Link
            href={`/orders/${order.id}`}
            className={cn(buttonVariants({ size: "sm" }), "w-full")}
          >
            Buka halaman detail pesanan
          </Link>
        </div>
      </SheetContent>
    </Sheet>
  );
};
