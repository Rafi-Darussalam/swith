import { randomUUID } from "node:crypto";

import type { Prisma } from "@/generated/prisma/client";

import {
  buildFreeRequestIncomingNotification,
  buildFreeRequestStatusNotification,
  toNotificationListItem,
} from "./notification-service";
import type {
  FreeRequestNotificationStatus,
  NotificationListResponse,
} from "./notification-service";

const loadPrisma = async () => {
  const { prisma } = await import("@/lib/prisma");
  return prisma;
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
    rejectionReason?: string | null;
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
  page: number;
  limit: number;
}): Promise<NotificationListResponse> => {
  const prisma = await loadPrisma();
  const where = { recipientUserId: params.recipientUserId };
  const [notifications, total, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where,
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      skip: (params.page - 1) * params.limit,
      take: params.limit,
      select: {
        id: true,
        category: true,
        title: true,
        body: true,
        aggregatedCount: true,
        isRead: true,
        createdAt: true,
      },
    }),
    prisma.notification.count({ where }),
    prisma.notification.count({
      where: { recipientUserId: params.recipientUserId, isRead: false },
    }),
  ]);

  return {
    data: notifications.map(toNotificationListItem),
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
}) => {
  const prisma = await loadPrisma();
  const result = await prisma.notification.updateMany({
    where: {
      id: params.notificationId,
      recipientUserId: params.recipientUserId,
      isRead: false,
    },
    data: {
      isRead: true,
      readAt: new Date(),
    },
  });

  return { updated: result.count === 1 };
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

  return { updatedCount: result.count };
};

export const notificationService = {
  listForRecipient: listNotificationsForRecipient,
  markReadForRecipient: markNotificationReadForRecipient,
  markAllReadForRecipient: markAllNotificationsReadForRecipient,
};
