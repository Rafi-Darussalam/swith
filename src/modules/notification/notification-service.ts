import type { AppUserRole } from "@/shared/schemas/auth.schema";

export const NOTIFICATION_TITLE_MAX_LENGTH = 150;
export const NOTIFICATION_BODY_MAX_LENGTH = 500;
export const NOTIFICATION_DEFAULT_PAGE = 1;
export const NOTIFICATION_DEFAULT_LIMIT = 20;
export const NOTIFICATION_MAX_LIMIT = 30;

export type OrderNotificationStatus =
  "paid" | "cancelled" | "disputed" | "completed" | "refunded";

export type FreeRequestNotificationStatus =
  "approved" | "rejected" | "expired" | "cancelled_by_supplier";

export interface FreeRequestIncomingNotificationContent {
  category: "free_request_incoming";
  title: string;
  body: string;
}

export interface FreeRequestStatusNotificationContent {
  category:
    | "free_request_approved"
    | "free_request_rejected"
    | "free_request_expired"
    | "free_request_cancelled_by_supplier";
  title: string;
  body: string;
  dedupKey: string;
}

export type NotificationEntityTypeValue = "order" | "free_request" | "listing";

export interface NotificationCreateData {
  recipientUserId: string;
  category: string;
  entityType: NotificationEntityTypeValue;
  entityId: string;
  dedupKey?: string | null;
  title: string;
  body: string;
}

export interface NormalizedNotificationCreateData {
  recipientUserId: string;
  category: string;
  entityType: NotificationEntityTypeValue;
  entityId: string;
  dedupKey: string | null;
  title: string;
  body: string;
}

export interface OrderNotificationContext {
  orderId: string;
  orderCode: string;
  listingTitleSnapshot: string;
  requesterUserId: string;
  supplierUserId: string;
}

export interface NotificationListItem {
  id: string;
  type: string;
  title: string;
  message: string;
  aggregatedCount: number;
  targetPath: string;
  isRead: boolean;
  createdAt: string;
}

export interface NotificationPaginationMetadata {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  unreadCount: number;
}

export interface NotificationListResponse {
  data: NotificationListItem[];
  meta: NotificationPaginationMetadata;
}

export const truncateNotificationText = (value: string, maxLength: number) =>
  value.slice(0, maxLength);

export const normalizeNotificationCreateData = (
  data: NotificationCreateData,
): NormalizedNotificationCreateData => ({
  recipientUserId: data.recipientUserId,
  category: data.category,
  entityType: data.entityType,
  entityId: data.entityId,
  dedupKey: data.dedupKey ?? null,
  title: truncateNotificationText(data.title, NOTIFICATION_TITLE_MAX_LENGTH),
  body: truncateNotificationText(data.body, NOTIFICATION_BODY_MAX_LENGTH),
});

const withNotificationTextLimits = <T extends NotificationCreateData>(
  data: T,
): T => ({
  ...data,
  title: truncateNotificationText(data.title, NOTIFICATION_TITLE_MAX_LENGTH),
  body: truncateNotificationText(data.body, NOTIFICATION_BODY_MAX_LENGTH),
});

export const buildOrderPendingPaymentDedupKey = (orderId: string) =>
  `order:${orderId}:pending_payment:supplier`;

export const buildOrderStatusDedupKey = (params: {
  orderId: string;
  toStatus: OrderNotificationStatus;
  recipientUserId: string;
}) => `order:${params.orderId}:${params.toStatus}:${params.recipientUserId}`;

export const buildOrderEventDedupKey = (params: {
  orderId: string;
  event: string;
  recipient: "requester" | "supplier";
}) => `order:${params.orderId}:${params.event}:${params.recipient}`;

const buildDefaultOrderStatusContent = (
  params: OrderNotificationContext & { toStatus: OrderNotificationStatus },
) => {
  const orderLabel = `"${params.listingTitleSnapshot}"`;

  switch (params.toStatus) {
    case "paid":
      return {
        requester: {
          title: "Pembayaran Berhasil",
          body: `Pembayaran untuk pesanan ${params.orderCode} (${orderLabel}) berhasil diterima. Dana ditahan di escrow sampai barang diterima.`,
        },
        supplier: {
          title: "Pesanan Telah Dibayar",
          body: `Pesanan ${params.orderCode} (${orderLabel}) telah dibayar. Anda dapat berkoordinasi dengan Peminta untuk pengambilan barang.`,
        },
      };
    case "cancelled":
      return {
        requester: {
          title: "Pesanan Dibatalkan",
          body: `Pesanan ${params.orderCode} untuk ${orderLabel} telah dibatalkan.`,
        },
        supplier: {
          title: "Pesanan Dibatalkan",
          body: `Pesanan ${params.orderCode} untuk ${orderLabel} telah dibatalkan dan stok telah dikembalikan.`,
        },
      };
    case "disputed":
      return {
        requester: {
          title: "Laporan Masalah Diterima",
          body: `Laporan masalah untuk pesanan ${params.orderCode} telah tercatat dan menunggu peninjauan Admin.`,
        },
        supplier: {
          title: "Pesanan Dilaporkan Bermasalah",
          body: `Peminta melaporkan masalah pada pesanan ${params.orderCode} (${orderLabel}). Pelepasan dana ditahan hingga Admin mengambil keputusan.`,
        },
      };
    case "completed":
      return {
        requester: {
          title: "Pesanan Selesai",
          body: `Pesanan ${params.orderCode} (${orderLabel}) telah selesai dan dana telah dilepas ke Pemasok.`,
        },
        supplier: {
          title: "Dana Pesanan Dilepas",
          body: `Dana untuk pesanan ${params.orderCode} (${orderLabel}) telah berhasil dilepas dan pesanan selesai.`,
        },
      };
    case "refunded":
      return {
        requester: {
          title: "Dana Pesanan Dikembalikan",
          body: `Dana untuk pesanan ${params.orderCode} (${orderLabel}) telah berhasil dikembalikan sesuai keputusan sengketa.`,
        },
        supplier: {
          title: "Pesanan Dikembalikan ke Peminta",
          body: `Dana pesanan ${params.orderCode} (${orderLabel}) telah dikembalikan ke Peminta sesuai keputusan sengketa.`,
        },
      };
    default:
      throw new Error("Status notifikasi pesanan tidak didukung.");
  }
};

export const buildOrderPendingPaymentNotification = (
  params: OrderNotificationContext & {
    listingUnitSnapshot: string;
    quantity: number;
  },
): NotificationCreateData =>
  withNotificationTextLimits({
    recipientUserId: params.supplierUserId,
    category: "order_pending_payment",
    entityType: "order",
    entityId: params.orderId,
    dedupKey: buildOrderPendingPaymentDedupKey(params.orderId),
    title: "Pesanan Baru Masuk",
    body: `Pesanan ${params.orderCode} untuk "${params.listingTitleSnapshot}" (${params.quantity} ${params.listingUnitSnapshot}) sedang menunggu pembayaran.`,
  });

export const buildOrderStatusNotifications = (
  params: OrderNotificationContext & {
    toStatus: OrderNotificationStatus;
    title?: string;
    requesterBody?: string;
    supplierBody?: string;
  },
): NotificationCreateData[] => {
  const defaults = buildDefaultOrderStatusContent(params);
  const requesterNotification = withNotificationTextLimits({
    recipientUserId: params.requesterUserId,
    category: `order_${params.toStatus}`,
    entityType: "order" as const,
    entityId: params.orderId,
    dedupKey: buildOrderStatusDedupKey({
      orderId: params.orderId,
      toStatus: params.toStatus,
      recipientUserId: params.requesterUserId,
    }),
    title: params.title ?? defaults.requester.title,
    body: params.requesterBody ?? defaults.requester.body,
  });
  const supplierNotification = withNotificationTextLimits({
    recipientUserId: params.supplierUserId,
    category: `order_${params.toStatus}`,
    entityType: "order" as const,
    entityId: params.orderId,
    dedupKey: buildOrderStatusDedupKey({
      orderId: params.orderId,
      toStatus: params.toStatus,
      recipientUserId: params.supplierUserId,
    }),
    title: params.title ?? defaults.supplier.title,
    body: params.supplierBody ?? defaults.supplier.body,
  });

  if (params.toStatus === "disputed" || params.toStatus === "completed") {
    return [supplierNotification, requesterNotification];
  }

  return [requesterNotification, supplierNotification];
};

export const buildLatePaymentReceivedNotification = (
  params: OrderNotificationContext,
): NotificationCreateData =>
  withNotificationTextLimits({
    recipientUserId: params.requesterUserId,
    category: "order_late_payment_refund",
    entityType: "order",
    entityId: params.orderId,
    dedupKey: buildOrderEventDedupKey({
      orderId: params.orderId,
      event: "late_paid",
      recipient: "requester",
    }),
    title: "Pembayaran Terlambat - Proses Pengembalian Dana",
    body: `Pembayaran untuk pesanan ${params.orderCode} diterima setelah pesanan dibatalkan. Proses pengembalian dana otomatis telah dibuat.`,
  });

export const buildLatePaymentRefundSucceededNotification = (
  params: OrderNotificationContext,
): NotificationCreateData =>
  withNotificationTextLimits({
    recipientUserId: params.requesterUserId,
    category: "order_refunded",
    entityType: "order",
    entityId: params.orderId,
    dedupKey: buildOrderEventDedupKey({
      orderId: params.orderId,
      event: "late_refund_succeeded",
      recipient: "requester",
    }),
    title: "Pengembalian Dana Berhasil",
    body: `Pembayaran terlambat untuk pesanan ${params.orderCode} ("${params.listingTitleSnapshot}") telah berhasil dikembalikan.`,
  });

export const buildRefundSucceededNotification = (
  params: OrderNotificationContext,
): NotificationCreateData =>
  withNotificationTextLimits({
    recipientUserId: params.requesterUserId,
    category: "order_refunded",
    entityType: "order",
    entityId: params.orderId,
    dedupKey: buildOrderEventDedupKey({
      orderId: params.orderId,
      event: "refund_succeeded",
      recipient: "requester",
    }),
    title: "Dana Pesanan Dikembalikan",
    body: `Dana untuk pesanan ${params.orderCode} ("${params.listingTitleSnapshot}") telah berhasil dikembalikan.`,
  });

export const buildDisputeDecidedNotifications = (
  params: OrderNotificationContext & { decisionSummary: string },
): NotificationCreateData[] => {
  const title = "Keputusan Sengketa Pesanan";
  const body = `Admin telah memutuskan sengketa pesanan ${params.orderCode} ("${params.listingTitleSnapshot}"): ${params.decisionSummary}.`;

  return [
    withNotificationTextLimits({
      recipientUserId: params.requesterUserId,
      category: "dispute_decided",
      entityType: "order" as const,
      entityId: params.orderId,
      dedupKey: buildOrderEventDedupKey({
        orderId: params.orderId,
        event: "dispute_decided",
        recipient: "requester",
      }),
      title,
      body,
    }),
    withNotificationTextLimits({
      recipientUserId: params.supplierUserId,
      category: "dispute_decided",
      entityType: "order" as const,
      entityId: params.orderId,
      dedupKey: buildOrderEventDedupKey({
        orderId: params.orderId,
        event: "dispute_decided",
        recipient: "supplier",
      }),
      title,
      body,
    }),
  ];
};

export const buildPayoutReversedNotification = (
  params: OrderNotificationContext,
): NotificationCreateData =>
  withNotificationTextLimits({
    recipientUserId: params.supplierUserId,
    category: "order_payout_reversed",
    entityType: "order",
    entityId: params.orderId,
    dedupKey: buildOrderEventDedupKey({
      orderId: params.orderId,
      event: "payout_reversed",
      recipient: "supplier",
    }),
    title: "Pencairan Dana Dibatalkan Bank",
    body: `Pencairan dana untuk pesanan ${params.orderCode} mengalami pengembalian (reversed) dan sedang diperiksa ulang.`,
  });

export const buildFreeRequestStatusNotification = (params: {
  freeRequestId: string;
  listingTitleSnapshot: string;
  status: FreeRequestNotificationStatus;
}): FreeRequestStatusNotificationContent => {
  const { freeRequestId, listingTitleSnapshot, status } = params;
  const listingLabel = '"' + listingTitleSnapshot + '"';
  let content: FreeRequestStatusNotificationContent;

  switch (status) {
    case "approved":
      content = {
        category: "free_request_approved",
        title: "Permintaan Disetujui",
        body:
          "Permintaan Anda untuk barang " + listingLabel + " telah disetujui.",
        dedupKey: "free_request:" + freeRequestId + ":approved",
      };
      break;
    case "rejected":
      content = {
        category: "free_request_rejected",
        title: "Permintaan Ditolak",
        body:
          "Permintaan Anda untuk barang " + listingLabel + " telah ditolak.",
        dedupKey: "free_request:" + freeRequestId + ":rejected",
      };
      break;
    case "expired":
      content = {
        category: "free_request_expired",
        title: "Permintaan Kedaluwarsa",
        body:
          "Permintaan Anda untuk barang " +
          listingLabel +
          " telah kedaluwarsa.",
        dedupKey: "free_request:" + freeRequestId + ":expired",
      };
      break;
    case "cancelled_by_supplier":
      content = {
        category: "free_request_cancelled_by_supplier",
        title: "Persetujuan Dibatalkan",
        body:
          "Persetujuan permintaan Anda untuk barang " +
          listingLabel +
          " telah dibatalkan oleh pemasok.",
        dedupKey: "free_request:" + freeRequestId + ":cancelled_by_supplier",
      };
      break;
    default:
      throw new Error("Unsupported free-request notification status");
  }

  return { ...content, body: content.body.slice(0, 500) };
};

export const buildFreeRequestIncomingNotification = (
  listingTitle: string,
): FreeRequestIncomingNotificationContent => ({
  category: "free_request_incoming" as const,
  title: "Permintaan Baru",
  body: ('Ada permintaan baru untuk barang "' + listingTitle + '".').slice(
    0,
    500,
  ),
});

export const mapNotificationCategoryToType = (category: string) => category;

export const getSafeNotificationTargetPath = (
  category: string,
  recipientRole?: AppUserRole,
) => {
  if (category === "free_request_incoming") {
    return "/supplier/listings";
  }

  if (category.startsWith("free_request_")) {
    return "/free-requests";
  }

  if (category.startsWith("order_") || category === "dispute_decided") {
    if (recipientRole === "pemasok") {
      return "/supplier/orders";
    }

    if (recipientRole === "admin") {
      return "/admin/disputes";
    }

    if (recipientRole === "peminta") {
      return "/orders";
    }

    if (category === "order_pending_payment") {
      return "/supplier/orders";
    }

    return "/orders";
  }

  return "/";
};

export const toNotificationListItem = (
  notification: {
    id: string;
    category: string;
    title: string;
    body: string;
    isRead: boolean;
    createdAt: Date;
    aggregatedCount?: number;
  },
  recipientRole?: AppUserRole,
): NotificationListItem => ({
  id: notification.id,
  type: mapNotificationCategoryToType(notification.category),
  title: notification.title,
  message: notification.body,
  targetPath: getSafeNotificationTargetPath(
    notification.category,
    recipientRole,
  ),
  isRead: notification.isRead,
  createdAt: notification.createdAt.toISOString(),
  aggregatedCount: notification.aggregatedCount ?? 1,
});
