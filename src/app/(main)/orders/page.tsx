import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { OrdersPageClient } from "@/features/order/components/orders-page-client";
import type { OrderListItem, OrderStatus } from "@/features/order/dummy-orders";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { listRequesterOrders } from "@/modules/order/order-lifecycle-service";
import type { RequesterOrderListItem } from "@/modules/order/order-schema";

export const metadata: Metadata = {
  title: "Pesanan Saya | Swith",
  description:
    "Pantau pembayaran escrow, konfirmasi penerimaan barang, dan riwayat transaksi Anda di Swith.",
};

const VALID_STATUSES = new Set<OrderStatus>([
  "pending_payment",
  "paid",
  "completed",
  "cancelled",
  "disputed",
  "refunded",
]);

const parsePageParam = (rawPage: string | undefined) => {
  if (rawPage === undefined) {
    return 1;
  }

  const parsed = Number(rawPage);

  if (!Number.isInteger(parsed) || parsed < 1) {
    return 1;
  }

  return parsed;
};

const parseStatusParam = (
  rawStatus: string | undefined,
): OrderStatus | undefined => {
  if (rawStatus !== undefined && VALID_STATUSES.has(rawStatus as OrderStatus)) {
    return rawStatus as OrderStatus;
  }

  return undefined;
};

const toOrderListItem = (order: RequesterOrderListItem): OrderListItem => {
  const supplierLocation =
    order.supplierDistrictName && order.supplierRegencyName
      ? `${order.supplierDistrictName}, ${order.supplierRegencyName}`
      : (order.supplierRegencyName ??
        order.supplierDistrictName ??
        "Lokasi tidak tersedia");

  return {
    id: order.id,
    orderCode: order.orderCode,
    listingTitle: order.listingTitleSnapshot,
    listingUnit: order.listingUnitSnapshot,
    quantity: order.quantity,
    unitPrice: order.unitPriceSnapshot,
    totalAmount: order.totalAmount,
    supplierName: order.supplierBusinessName ?? "Pemasok",
    supplierLocation,
    supplierVerified: order.supplierVerified,
    supplierWhatsappUrl: order.counterpartyWhatsappUrl ?? undefined,
    status: order.status,
    createdAt: order.createdAt,
    paymentExpiresAt: order.paymentExpiresAt,
    autoConfirmAt: order.autoConfirmAt ?? undefined,
    completedAt: order.completedAt ?? undefined,
    cancelledAt: order.cancelledAt ?? undefined,
    settlement:
      order.settlement !== null
        ? {
            type: order.settlement.settlementType,
            status: order.settlement.status,
            settledAt: order.settlement.settledAt ?? undefined,
          }
        : undefined,
    dispute:
      order.disputeDecision !== null
        ? {
            reason: "Laporan masalah pesanan",
            createdAt: order.createdAt,
            decision: order.disputeDecision,
          }
        : undefined,
  };
};

const RequesterOrdersContent = async ({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; status?: string }>;
}) => {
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

  const resolvedParams = await searchParams;
  const page = parsePageParam(resolvedParams.page);
  const status = parseStatusParam(resolvedParams.status);

  const result = await listRequesterOrders(
    { userId: session.user.id, role: user.role },
    { page, limit: 20, ...(status !== undefined ? { status } : {}) },
  );

  const initialOrders = result.data.map(toOrderListItem);

  return (
    <OrdersPageClient
      key={`${String(result.meta.page)}-${status ?? "all"}`}
      initialOrders={initialOrders}
      pagination={result.meta}
      initialStatusFilter={status ?? "all"}
    />
  );
};

export default function OrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; status?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="text-muted-foreground mx-auto w-full max-w-5xl px-4 py-8 text-sm md:px-6">
          Memuat daftar pesanan...
        </div>
      }
    >
      <RequesterOrdersContent searchParams={searchParams} />
    </Suspense>
  );
}
