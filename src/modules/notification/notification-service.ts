export type FreeRequestNotificationStatus =
  "approved" | "rejected" | "expired" | "cancelled_by_supplier";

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

export const buildFreeRequestStatusNotification = (params: {
  freeRequestId: string;
  listingTitleSnapshot: string;
  status: FreeRequestNotificationStatus;
  rejectionReason?: string | null;
}): FreeRequestStatusNotificationContent => {
  const { freeRequestId, listingTitleSnapshot, status, rejectionReason } =
    params;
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
          "Permintaan Anda untuk barang " +
          listingLabel +
          " telah ditolak." +
          (rejectionReason === undefined || rejectionReason === null
            ? ""
            : " Alasan: " + rejectionReason),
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

export const buildFreeRequestIncomingNotification = (listingTitle: string) => ({
  category: "free_request_incoming" as const,
  title: "Permintaan Baru",
  body: ('Ada permintaan baru untuk barang "' + listingTitle + '".').slice(
    0,
    500,
  ),
});

export const mapNotificationCategoryToType = (category: string) => category;

export const getSafeNotificationTargetPath = (category: string) => {
  if (category === "free_request_incoming") {
    return "/supplier/listings";
  }

  // The requester free-request page is not registered in this branch yet.
  return "/";
};

export const toNotificationListItem = (notification: {
  id: string;
  category: string;
  title: string;
  body: string;
  aggregatedCount: number;
  isRead: boolean;
  createdAt: Date;
}): NotificationListItem => ({
  id: notification.id,
  type: mapNotificationCategoryToType(notification.category),
  title: notification.title,
  message: notification.body,
  aggregatedCount: notification.aggregatedCount,
  targetPath: getSafeNotificationTargetPath(notification.category),
  isRead: notification.isRead,
  createdAt: notification.createdAt.toISOString(),
});
