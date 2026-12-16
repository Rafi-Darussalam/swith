import type { Prisma } from "@/generated/prisma/client";
import {
  lockListingsByIdsTx,
  restoreListingStockTx,
} from "@/modules/listing/listing-stock";
import type { LockedListingRecord } from "@/modules/listing/listing-stock";

export const ORDER_PAYMENT_EXPIRED_CANCEL_REASON =
  "Batas waktu pembayaran (60 menit) telah berakhir.";

export interface OverduePendingOrderRecord {
  id: string;
  orderCode: string;
  listingId: string;
  supplierUserId: string;
  requesterUserId: string;
  quantity: number;
  listingTitleSnapshot: string;
}

export const expireOverduePendingOrderTx = async (
  tx: Prisma.TransactionClient,
  params: {
    order: OverduePendingOrderRecord;
    now: Date;
  },
) => {
  const { order, now } = params;

  const updated = await tx.order.updateMany({
    where: {
      id: order.id,
      status: "pending_payment",
      paymentExpiresAt: { lte: now },
    },
    data: {
      status: "cancelled",
      cancelledAt: now,
      cancelReason: ORDER_PAYMENT_EXPIRED_CANCEL_REASON,
    },
  });

  if (updated.count === 0) {
    return {
      expired: false,
      updatedListing: null as LockedListingRecord | null,
    };
  }

  const updatedListing = await restoreListingStockTx(tx, {
    listingId: order.listingId,
    quantity: order.quantity,
  });

  await tx.notification.createMany({
    data: [
      {
        recipientUserId: order.requesterUserId,
        category: "order_cancelled",
        entityType: "order",
        entityId: order.id,
        dedupKey: `order:${order.id}:cancelled:requester`,
        title: "Pesanan Dibatalkan Otomatis",
        body: `Pesanan ${order.orderCode} untuk "${order.listingTitleSnapshot}" dibatalkan otomatis karena melewati batas waktu pembayaran.`,
      },
      {
        recipientUserId: order.supplierUserId,
        category: "order_cancelled",
        entityType: "order",
        entityId: order.id,
        dedupKey: `order:${order.id}:cancelled:supplier`,
        title: "Pesanan Dibatalkan Otomatis",
        body: `Pesanan ${order.orderCode} untuk "${order.listingTitleSnapshot}" dibatalkan otomatis karena melewati batas waktu pembayaran dan stok telah dikembalikan.`,
      },
    ],
    skipDuplicates: true,
  });

  return {
    expired: true,
    updatedListing,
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
