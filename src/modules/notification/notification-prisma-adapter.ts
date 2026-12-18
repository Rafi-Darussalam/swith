import { randomUUID } from "node:crypto";

import type { Prisma } from "@/generated/prisma/client";
import { DomainError } from "@/lib/errors";
import { logSecurityEvent } from "@/lib/logger";
import type { SecurityLogEntry } from "@/lib/logger";
import type { AppUserRole } from "@/shared/schemas/auth.schema";

import {
  buildDisputeDecidedNotifications,
  buildFreeRequestIncomingNotification,
  buildFreeRequestStatusNotification,
  buildLatePaymentReceivedNotification,
  buildLatePaymentRefundSucceededNotification,
  buildOrderPendingPaymentNotification,
  buildOrderStatusNotifications,
  buildPayoutReversedNotification,
  buildRefundSucceededNotification,
  normalizeNotificationCreateData,
  toNotificationListItem,
} from "./notification-service";
import type {
  FreeRequestNotificationStatus,
  NotificationCreateData,
  NotificationListResponse,
  OrderNotificationContext,
  OrderNotificationStatus,
} from "./notification-service";

const HTTP_NOT_FOUND = 404;
const PRISMA_MAX_INT32 = 2_147_483_647;

export interface NotificationCreateManyDelegate {
  createMany: (args: {
    data: Prisma.NotificationCreateManyInput[];
    skipDuplicates?: boolean;
  }) => Promise<{ count: number }>;
}

export type NotificationTransactionClient = {
  notification: NotificationCreateManyDelegate;
};

const loadPrisma = async () => {
  const { prisma } = await import("@/lib/prisma");

  return prisma;
};

export const createNotificationsTx = async (
  tx: NotificationTransactionClient,
  notifications: NotificationCreateData[],
) => {
  if (notifications.length === 0) {
    return;
  }

  await tx.notification.createMany({
    data: notifications.map(normalizeNotificationCreateData),
    skipDuplicates: true,
  });
};

export const createOrderPendingPaymentNotificationTx = async (
  tx: NotificationTransactionClient,
  params: OrderNotificationContext & {
    listingUnitSnapshot: string;
    quantity: number;
  },
) => {
  await createNotificationsTx(tx, [
    buildOrderPendingPaymentNotification(params),
  ]);
};

export const createOrderStatusNotificationsTx = async (
  tx: NotificationTransactionClient,
  params: OrderNotificationContext & {
    toStatus: OrderNotificationStatus;
    title?: string;
    requesterBody?: string;
    supplierBody?: string;
  },
) => {
  await createNotificationsTx(tx, buildOrderStatusNotifications(params));
};

export const createLatePaymentReceivedNotificationTx = async (
  tx: NotificationTransactionClient,
  params: OrderNotificationContext,
) => {
  await createNotificationsTx(tx, [
    buildLatePaymentReceivedNotification(params),
  ]);
};

export const createLatePaymentRefundSucceededNotificationTx = async (
  tx: NotificationTransactionClient,
  params: OrderNotificationContext,
) => {
  await createNotificationsTx(tx, [
    buildLatePaymentRefundSucceededNotification(params),
  ]);
};

export const createRefundSucceededNotificationTx = async (
  tx: NotificationTransactionClient,
  params: OrderNotificationContext,
) => {
  await createNotificationsTx(tx, [buildRefundSucceededNotification(params)]);
};

export const createDisputeDecidedNotificationsTx = async (
  tx: NotificationTransactionClient,
  params: OrderNotificationContext & { decisionSummary: string },
) => {
  await createNotificationsTx(tx, buildDisputeDecidedNotifications(params));
};

export const createPayoutReversedNotificationTx = async (
  tx: NotificationTransactionClient,
  params: OrderNotificationContext,
) => {
  await createNotificationsTx(tx, [buildPayoutReversedNotification(params)]);
};

export const createFreeRequestIncomingNotification = async (
  tx: Prisma.TransactionClient,
  params: {
    recipientUserId: string;
    listingId: string;
    listingTitleSnapshot: string;
    createdAt: Date;
  },
) => {
  const content = buildFreeRequestIncomingNotification(
    params.listingTitleSnapshot,
  );

  await tx.$executeRaw`
    INSERT INTO "notifications" (
      "id",
      "recipient_user_id",
      "category",
      "entity_type",
      "entity_id",
      "dedup_key",
      "title",
      "body",
      "aggregated_count",
      "is_read",
      "created_at",
      "updated_at"
    )
    VALUES (
      ${randomUUID()},
      ${params.recipientUserId},
      'free_request_incoming',
      'listing',
      ${params.listingId}::uuid,
      NULL,
      ${content.title},
      ${content.body},
      1,
      FALSE,
      ${params.createdAt},
      ${params.createdAt}
    )
    ON CONFLICT ("recipient_user_id", "entity_id")
      WHERE "category" = 'free_request_incoming' AND "is_read" = FALSE
    DO UPDATE SET
      "aggregated_count" = "notifications"."aggregated_count" + 1,
      "updated_at" = GREATEST(
        "notifications"."updated_at",
        EXCLUDED."updated_at"
      )
  `;
};

export const createFreeRequestStatusNotification = async (
  tx: Prisma.TransactionClient,
  params: {
    freeRequestId: string;
    recipientUserId: string;
    listingTitleSnapshot: string;
    status: FreeRequestNotificationStatus;
    createdAt: Date;
  },
) => {
  const content = buildFreeRequestStatusNotification(params);

  await tx.notification.create({
    data: {
      recipientUserId: params.recipientUserId,
      category: content.category,
      entityType: "free_request",
      entityId: params.freeRequestId,
      dedupKey: content.dedupKey,
      title: content.title,
      body: content.body,
      aggregatedCount: 1,
      isRead: false,
      createdAt: params.createdAt,
      updatedAt: params.createdAt,
    },
  });
};

export const listNotificationsForRecipient = async (params: {
  recipientUserId: string;
  recipientRole?: AppUserRole;
  page: number;
  limit: number;
}): Promise<NotificationListResponse> => {
  const prisma = await loadPrisma();
  const where = { recipientUserId: params.recipientUserId };
  const skip = (params.page - 1) * params.limit;
  const notificationsQuery =
    skip > PRISMA_MAX_INT32
      ? Promise.resolve([])
      : prisma.notification.findMany({
          where,
          orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
          skip,
          take: params.limit,
          select: {
            id: true,
            category: true,
            title: true,
            body: true,
            isRead: true,
            createdAt: true,
            aggregatedCount: true,
          },
        });
  const [notifications, total, unreadCount] = await Promise.all([
    notificationsQuery,
    prisma.notification.count({ where }),
    prisma.notification.count({
      where: { recipientUserId: params.recipientUserId, isRead: false },
    }),
  ]);

  return {
    data: notifications.map((notification) =>
      toNotificationListItem(notification, params.recipientRole),
    ),
    meta: {
      page: params.page,
      limit: params.limit,
      total,
      totalPages: Math.ceil(total / params.limit),
      unreadCount,
    },
  };
};

export const markNotificationReadForRecipient = async (params: {
  recipientUserId: string;
  notificationId: string;
  now?: Date;
  requestId?: string;
  logEvent?: (entry: SecurityLogEntry) => void;
}): Promise<{ updated: boolean }> => {
  const prisma = await loadPrisma();
  const logEvent = params.logEvent ?? logSecurityEvent;
  const requestId = params.requestId ?? "internal";
  const readAt = params.now ?? new Date();
  const updateResult = await prisma.notification.updateMany({
    where: {
      id: params.notificationId,
      recipientUserId: params.recipientUserId,
      isRead: false,
    },
    data: {
      isRead: true,
      readAt,
    },
  });

  if (updateResult?.count === 1) {
    return { updated: true };
  }

  const existing = await prisma.notification.findUnique({
    where: { id: params.notificationId },
    select: { recipientUserId: true },
  });

  if (existing?.recipientUserId !== params.recipientUserId) {
    logEvent({
      component: "notification",
      actorId: params.recipientUserId,
      event: "notification.mark_read.not_found_or_not_owner",
      outcome: "denied",
      requestId,
      details: {
        notificationId: params.notificationId,
      },
    });

    throw new DomainError({
      code: "NOT_FOUND",
      httpStatus: HTTP_NOT_FOUND,
      safeMessage: "Notifikasi tidak ditemukan.",
    });
  }

  return { updated: false };
};

export const markNotificationUnreadForRecipient = async (params: {
  recipientUserId: string;
  notificationId: string;
  requestId?: string;
  logEvent?: (entry: SecurityLogEntry) => void;
}): Promise<{ updated: boolean }> => {
  const prisma = await loadPrisma();
  const logEvent = params.logEvent ?? logSecurityEvent;
  const requestId = params.requestId ?? "internal";
  const updateResult = await prisma.notification.updateMany({
    where: {
      id: params.notificationId,
      recipientUserId: params.recipientUserId,
      isRead: true,
    },
    data: {
      isRead: false,
      readAt: null,
    },
  });

  if (updateResult?.count === 1) {
    return { updated: true };
  }

  const existing = await prisma.notification.findUnique({
    where: { id: params.notificationId },
    select: { recipientUserId: true },
  });

  if (existing?.recipientUserId !== params.recipientUserId) {
    logEvent({
      component: "notification",
      actorId: params.recipientUserId,
      event: "notification.mark_unread.not_found_or_not_owner",
      outcome: "denied",
      requestId,
      details: {
        notificationId: params.notificationId,
      },
    });

    throw new DomainError({
      code: "NOT_FOUND",
      httpStatus: HTTP_NOT_FOUND,
      safeMessage: "Notifikasi tidak ditemukan.",
    });
  }

  return { updated: false };
};

export const markAllNotificationsReadForRecipient = async (
  recipientUserId: string,
) => {
  const prisma = await loadPrisma();
  const result = await prisma.notification.updateMany({
    where: { recipientUserId, isRead: false },
    data: {
      isRead: true,
      readAt: new Date(),
    },
  });

  return { updatedCount: result?.count ?? 0 };
};

export const notificationService = {
  listForRecipient: listNotificationsForRecipient,
  markReadForRecipient: markNotificationReadForRecipient,
  markUnreadForRecipient: markNotificationUnreadForRecipient,
  markAllReadForRecipient: markAllNotificationsReadForRecipient,
};
