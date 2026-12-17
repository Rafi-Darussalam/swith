import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { OrdersPageClient } from "@/features/order/components/orders-page-client";
import { toOrderCardItem } from "@/features/order/utils/order-ui-utils";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { listRequesterOrders } from "@/modules/order/order-lifecycle-service";

export const metadata: Metadata = {
  title: "Pesanan Saya | Swith",
  description:
    "Pantau pembayaran escrow, konfirmasi penerimaan barang, dan riwayat transaksi Anda di Swith.",
};

const OrdersPageFallback = () => (
  <div className="mx-auto w-full max-w-7xl space-y-6 px-4 pt-4 pb-28 md:px-6 md:pt-8 md:pb-12">
    <div className="space-y-2">
      <Skeleton className="h-7 w-44" />
      <Skeleton className="h-4 w-80 max-w-full" />
    </div>
    <Skeleton className="h-10 w-full" />
    <div className="space-y-4">
      <Skeleton className="h-48 w-full rounded-xl" />
      <Skeleton className="h-48 w-full rounded-xl" />
    </div>
  </div>
);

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

  const initialOrders = result.data.map(toOrderCardItem);

  return <OrdersPageClient initialOrders={initialOrders} />;
};

export default function OrdersPage() {
  return (
    <Suspense fallback={<OrdersPageFallback />}>
      <RequesterOrdersContent />
    </Suspense>
  );
}
