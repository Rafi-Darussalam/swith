import type { Prisma } from "@/generated/prisma/client";
import { DomainError } from "@/lib/errors";
import { logSecurityEvent } from "@/lib/logger";
import type { SecurityLogEntry } from "@/lib/logger";
import type { AppUserRole } from "@/shared/schemas/auth.schema";

import {
  buildDisputeDecidedNotifications,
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
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          skip,
          take: params.limit,
          select: {
            id: true,
            category: true,
            title: true,
            body: true,
            isRead: true,
            createdAt: true,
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
  markAllReadForRecipient: markAllNotificationsReadForRecipient,
};
