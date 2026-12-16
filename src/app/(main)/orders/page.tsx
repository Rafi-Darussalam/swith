import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  formatRupiah,
  OrderStatusBadge,
  SettlementStatusBadge,
} from "@/features/order/components/order-status-badge";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { listRequesterOrders } from "@/modules/order/order-lifecycle-service";

const RequesterOrdersContent = async () => {
  const session = await auth.api.getSession({ headers: await headers() });

  if (session === null) {
    redirect("/login?callbackUrl=/orders");
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true },
  });

  if (user === null) {
    redirect("/login?callbackUrl=/orders");
  }

  if (user.role === "pemasok") {
    redirect("/supplier/orders");
  }

  if (user.role === "admin") {
    redirect("/admin/disputes");
  }

  const result = await listRequesterOrders(
    { userId: session.user.id, role: user.role },
    { page: 1, limit: 30 },
  );

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Pesanan Saya</h1>
        <p className="text-muted-foreground text-sm">
          Riwayat pesanan berbayar Anda beserta status pembayaran dan escrow.
        </p>
      </div>

      {result.data.length === 0 ? (
        <Card>
          <CardContent className="text-muted-foreground py-10 text-center text-sm">
            Anda belum memiliki pesanan berbayar.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4">
          {result.data.map((order) => (
            <Card key={order.id}>
              <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 space-y-0">
                <div>
                  <CardTitle className="text-base">
                    <Link
                      href={`/orders/${order.id}`}
                      className="hover:underline"
                    >
                      {order.listingTitleSnapshot}
                    </Link>
                  </CardTitle>
                  <p className="text-muted-foreground text-xs">
                    {order.orderCode} &bull; {order.quantity}{" "}
                    {order.listingUnitSnapshot}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <OrderStatusBadge status={order.status} />
                  {order.settlementStatus !== null ? (
                    <SettlementStatusBadge status={order.settlementStatus} />
                  ) : null}
                </div>
              </CardHeader>
              <CardContent className="flex flex-wrap items-center justify-between gap-3 text-sm">
                <p className="font-semibold">
                  {formatRupiah(order.totalAmount)}
                </p>
                <div className="flex items-center gap-2">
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
                      <Button size="sm">WhatsApp Pemasok</Button>
                    </a>
                  ) : null}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </section>
  );
};

export default function OrdersPage() {
  return (
    <div className="mx-auto w-full max-w-5xl px-4 pt-4 pb-28 md:px-6 md:pt-8 md:pb-12">
      <Suspense
        fallback={
          <div className="text-muted-foreground text-sm">
            Memuat daftar pesanan...
          </div>
        }
      >
        <RequesterOrdersContent />
      </Suspense>
    </div>
  );
}
