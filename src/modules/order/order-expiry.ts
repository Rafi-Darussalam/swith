import type { Prisma } from "@/generated/prisma/client";
import {
  lockListingsByIdsTx,
  restoreListingStockTx,
} from "@/modules/listing/listing-stock";
import type { LockedListingRecord } from "@/modules/listing/listing-stock";

export const ORDER_PAYMENT_EXPIRED_CANCEL_REASON =
  "Batas waktu pembayaran (60 menit) telah berakhir.";

export const ORDER_MANUAL_CANCEL_DEFAULT_REASON =
  "Dibatalkan oleh Peminta sebelum pembayaran.";

export const ORDER_PAYMENT_FAILED_CANCEL_REASON =
  "Pembayaran gagal di penyedia pembayaran.";

export interface PendingOrderCancellationRecord {
  id: string;
  orderCode: string;
  listingId: string;
  supplierUserId: string;
  requesterUserId: string;
  quantity: number;
  listingTitleSnapshot: string;
}

export type OverduePendingOrderRecord = PendingOrderCancellationRecord;

export const cancelPendingOrderTx = async (
  tx: Prisma.TransactionClient,
  params: {
    order: PendingOrderCancellationRecord;
    now: Date;
    cancelReason: string;
    paymentTxNextStatus: "expired" | "failed";
    requireExpired?: boolean;
    notificationTitle?: string;
    requesterNotificationBody?: string;
    supplierNotificationBody?: string;
  },
) => {
  const { order, now, cancelReason, paymentTxNextStatus } = params;

  const updated = await tx.order.updateMany({
    where: {
      id: order.id,
      status: "pending_payment",
      ...(params.requireExpired === true
        ? { paymentExpiresAt: { lte: now } }
        : {}),
    },
    data: {
      status: "cancelled",
      cancelledAt: now,
      cancelReason,
    },
  });

  if (updated.count === 0) {
    return {
      cancelled: false,
      updatedListing: null as LockedListingRecord | null,
    };
  }

  await tx.paymentTransaction.updateMany({
    where: {
      orderId: order.id,
      status: "initiated",
    },
    data: {
      status: paymentTxNextStatus,
    },
  });

  const updatedListing = await restoreListingStockTx(tx, {
    listingId: order.listingId,
    quantity: order.quantity,
  });

  const title = params.notificationTitle ?? "Pesanan Dibatalkan";
  const requesterBody =
    params.requesterNotificationBody ??
    `Pesanan ${order.orderCode} untuk "${order.listingTitleSnapshot}" telah dibatalkan.`;
  const supplierBody =
    params.supplierNotificationBody ??
    `Pesanan ${order.orderCode} untuk "${order.listingTitleSnapshot}" telah dibatalkan dan stok telah dikembalikan.`;

  await tx.notification.createMany({
    data: [
      {
        recipientUserId: order.requesterUserId,
        category: "order_cancelled",
        entityType: "order",
        entityId: order.id,
        dedupKey: `order:${order.id}:cancelled:requester`,
        title,
        body: requesterBody,
      },
      {
        recipientUserId: order.supplierUserId,
        category: "order_cancelled",
        entityType: "order",
        entityId: order.id,
        dedupKey: `order:${order.id}:cancelled:supplier`,
        title,
        body: supplierBody,
      },
    ],
    skipDuplicates: true,
  });

  return {
    cancelled: true,
    updatedListing,
  };
};

export const expireOverduePendingOrderTx = async (
  tx: Prisma.TransactionClient,
  params: {
    order: OverduePendingOrderRecord;
    now: Date;
  },
) => {
  const result = await cancelPendingOrderTx(tx, {
    order: params.order,
    now: params.now,
    cancelReason: ORDER_PAYMENT_EXPIRED_CANCEL_REASON,
    paymentTxNextStatus: "expired",
    requireExpired: true,
    notificationTitle: "Pesanan Dibatalkan Otomatis",
    requesterNotificationBody: `Pesanan ${params.order.orderCode} untuk "${params.order.listingTitleSnapshot}" dibatalkan otomatis karena melewati batas waktu pembayaran.`,
    supplierNotificationBody: `Pesanan ${params.order.orderCode} untuk "${params.order.listingTitleSnapshot}" dibatalkan otomatis karena melewati batas waktu pembayaran dan stok telah dikembalikan.`,
  });

  return {
    expired: result.cancelled,
    updatedListing: result.updatedListing,
  };
};

export const expireOverduePendingOrdersForRequesterTx = async (
  tx: Prisma.TransactionClient,
  params: {
    requesterUserId: string;
    targetListingId: string;
    now: Date;
  },
) => {
  const overdueOrders = await tx.order.findMany({
    where: {
      requesterUserId: params.requesterUserId,
      status: "pending_payment",
      paymentExpiresAt: { lte: params.now },
    },
    orderBy: { id: "asc" },
    select: {
      id: true,
      orderCode: true,
      listingId: true,
      supplierUserId: true,
      requesterUserId: true,
      quantity: true,
      listingTitleSnapshot: true,
    },
  });

  const listingIdsToLock = [
    params.targetListingId,
    ...overdueOrders.map((order) => order.listingId),
  ];

  const lockedListings = await lockListingsByIdsTx(tx, listingIdsToLock);

  for (const order of overdueOrders) {
    const result = await expireOverduePendingOrderTx(tx, {
      order,
      now: params.now,
    });

    if (result.expired && result.updatedListing !== null) {
      lockedListings.set(result.updatedListing.id, result.updatedListing);
    }
  }

  return lockedListings;
};
