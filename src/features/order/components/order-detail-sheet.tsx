"use client";

import { ExternalLink } from "lucide-react";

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
  OrderStatusBadge,
  SettlementStatusBadge,
} from "@/features/order/components/order-status-badge";
import {
  buildSupplierWhatsAppUrl,
  canViewSupplierContact,
  formatOrderDateTime,
  formatRupiah,
  type OrderListItem,
} from "@/features/order/dummy-orders";
import { cn } from "@/lib/utils";

interface OrderDetailSheetProps {
  order: OrderListItem | null;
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
            {order.settlement ? (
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
                {formatRupiah(order.unitPrice)} / {order.listingUnit}
              </span>
            </div>
            <div className="flex justify-between pt-1 font-semibold">
              <span>Total pembayaran</span>
              <span className="numeric text-base">
                {formatRupiah(order.totalAmount)}
              </span>
            </div>
          </div>

          {whatsappUrl ? (
            <a
              href={whatsappUrl}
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

          {order.dispute ? (
            <div className="border-border space-y-2 rounded-lg border p-3.5">
              <p className="text-muted-foreground text-xs font-medium">
                Laporan masalah · {formatOrderDateTime(order.dispute.createdAt)}
              </p>
              <p className="leading-relaxed">{order.dispute.reason}</p>
              {order.dispute.decision ? (
                <div className="bg-muted space-y-1 rounded-md p-3 text-xs">
                  <p className="font-medium">
                    Keputusan Admin:{" "}
                    {order.dispute.decision === "release_to_supplier"
                      ? "Dana dilepas ke pemasok"
                      : "Dana dikembalikan ke peminta"}
                  </p>
                  {order.dispute.decisionNote ? (
                    <p className="text-muted-foreground">
                      {order.dispute.decisionNote}
                    </p>
                  ) : null}
                </div>
              ) : (
                <p className="text-muted-foreground text-xs">
                  Menunggu keputusan final Admin.
                </p>
              )}
            </div>
          ) : null}
        </div>
      </SheetContent>
    </Sheet>
  );
};
