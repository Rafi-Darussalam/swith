import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { SupplierOrderListItem } from "@/modules/order/order-schema";

import {
  formatRupiah,
  getDisputeDecisionLabel,
  OrderStatusBadge,
  SettlementStatusBadge,
} from "./order-status-badge";

interface SupplierOrdersViewProps {
  orders: SupplierOrderListItem[];
}

export const SupplierOrdersView = ({ orders }: SupplierOrdersViewProps) => (
  <section className="space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Pesanan Masuk</h1>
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

    {orders.length === 0 ? (
      <Card>
        <CardContent className="text-muted-foreground py-10 text-center text-sm">
          Belum ada pesanan masuk untuk postingan Anda.
        </CardContent>
      </Card>
    ) : (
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
                  Kode Pesanan: {order.orderCode}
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
              <div className="grid gap-3 text-sm sm:grid-cols-3">
                <div>
                  <p className="text-muted-foreground text-xs">Jumlah</p>
                  <p className="font-medium">
                    {order.quantity} {order.listingUnitSnapshot}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground text-xs">Total Harga</p>
                  <p className="font-medium">
                    {formatRupiah(order.totalAmount)}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground text-xs">Peminta</p>
                  <p className="font-medium">{order.requesterNameSnapshot}</p>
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
                <Link href={`/orders/${order.id}`}>
                  <Button size="sm" variant="outline">
                    Lihat Detail
                  </Button>
                </Link>
                {order.counterpartyWhatsappUrl !== null ? (
                  <a
                    href={order.counterpartyWhatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <Button size="sm" variant="default">
                      Hubungi Peminta via WhatsApp
                    </Button>
                  </a>
                ) : (
                  <span className="text-muted-foreground text-xs">
                    Kontak WhatsApp tersedia setelah pembayaran terkonfirmasi.
                  </span>
                )}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    )}
  </section>
);
