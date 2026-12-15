import type { Metadata } from "next";

import { OrdersPageClient } from "@/features/order/components/orders-page-client";
import { DUMMY_ORDERS } from "@/features/order/dummy-orders";

export const metadata: Metadata = {
  title: "Pesanan Saya | Swith",
  description:
    "Pantau pembayaran escrow, konfirmasi penerimaan barang, dan riwayat transaksi Anda di Swith.",
};

const OrdersPage = () => <OrdersPageClient initialOrders={DUMMY_ORDERS} />;

export default OrdersPage;
