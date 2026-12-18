import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { createNotificationRouteHandler } from "@/app/api/v1/notifications/handler";
import { DomainError } from "@/lib/errors";

import {
  disconnectTestPrisma,
  getTestPrisma,
} from "../../../../test/helpers/db";
import {
  createNotificationsTx,
  createOrderStatusNotificationsTx,
  listNotificationsForRecipient,
  markNotificationReadForRecipient,
  notificationService,
} from "../index";
import type {
  NotificationListResponse,
  OrderNotificationContext,
} from "../index";

const RUN_TAG = randomUUID().slice(0, 8);
const REQUESTER_ID = `int-nreq-${RUN_TAG}`;
const SUPPLIER_ID = `int-nsup-${RUN_TAG}`;
const OTHER_USER_ID = `int-nother-${RUN_TAG}`;
const USER_IDS = [REQUESTER_ID, SUPPLIER_ID, OTHER_USER_ID];

const orderContext: OrderNotificationContext = {
  orderId: randomUUID(),
  orderCode: "SW-20261217-NOTI",
  listingTitleSnapshot: "Kain Perca Katun",
  requesterUserId: REQUESTER_ID,
  supplierUserId: SUPPLIER_ID,
};

describe("Notification module US-408 (PostgreSQL integration)", () => {
  beforeAll(async () => {
    const prisma = getTestPrisma();

    await prisma.user.createMany({
      data: [
        {
          id: REQUESTER_ID,
          name: "Requester Notifikasi",
          email: `nreq-${RUN_TAG}@example.test`,
          role: "peminta",
        },
        {
          id: SUPPLIER_ID,
          name: "Supplier Notifikasi",
          email: `nsup-${RUN_TAG}@example.test`,
          role: "pemasok",
        },
        {
          id: OTHER_USER_ID,
          name: "Other Notifikasi",
          email: `nother-${RUN_TAG}@example.test`,
          role: "peminta",
        },
      ],
    });
  });

  beforeEach(async () => {
    const prisma = getTestPrisma();

    await prisma.notification.deleteMany({
      where: { recipientUserId: { in: USER_IDS } },
    });
  });

  afterAll(async () => {
    const prisma = getTestPrisma();

    await prisma.notification.deleteMany({
      where: { recipientUserId: { in: USER_IDS } },
    });
    await prisma.user.deleteMany({ where: { id: { in: USER_IDS } } });
    await disconnectTestPrisma();
  });

  it("persists status-change notifications atomically once per dedup key on repeated triggers", async () => {
    const prisma = getTestPrisma();

    await prisma.$transaction(async (tx) => {
      await createOrderStatusNotificationsTx(tx, {
        ...orderContext,
        toStatus: "paid",
      });
      await createOrderStatusNotificationsTx(tx, {
        ...orderContext,
        toStatus: "paid",
      });
    });

    const notifications = await prisma.notification.findMany({
      where: { entityId: orderContext.orderId },
      orderBy: { recipientUserId: "asc" },
    });

    expect(notifications).toHaveLength(2);
    expect(notifications.map((item) => item.dedupKey).sort()).toEqual(
      [
        `order:${orderContext.orderId}:paid:${REQUESTER_ID}`,
        `order:${orderContext.orderId}:paid:${SUPPLIER_ID}`,
      ].sort(),
    );
    expect(notifications.every((item) => item.category === "order_paid")).toBe(
      true,
    );
    expect(notifications.every((item) => item.isRead === false)).toBe(true);
    expect(notifications.every((item) => item.readAt === null)).toBe(true);
  });

  it("truncates notification text to the schema limits before persisting", async () => {
    const prisma = getTestPrisma();
    const orderId = randomUUID();

    await prisma.$transaction(async (tx) => {
      await createNotificationsTx(tx, [
        {
          recipientUserId: REQUESTER_ID,
          category: "order_paid",
          entityType: "order",
          entityId: orderId,
          dedupKey: `order:${orderId}:paid:${REQUESTER_ID}`,
          title: "t".repeat(200),
          body: "b".repeat(600),
        },
      ]);
    });

    const stored = await prisma.notification.findUniqueOrThrow({
      where: { dedupKey: `order:${orderId}:paid:${REQUESTER_ID}` },
    });

    expect(stored.title).toHaveLength(150);
    expect(stored.body).toHaveLength(500);
  });

  it("lists only the recipient's notifications newest-first with pagination and unread count", async () => {
    const prisma = getTestPrisma();
    const baseTime = new Date("2026-12-01T00:00:00.000Z").getTime();

    await prisma.notification.createMany({
      data: Array.from({ length: 25 }, (_, index) => ({
        recipientUserId: REQUESTER_ID,
        category: "order_paid",
        entityType: "order" as const,
        entityId: orderContext.orderId,
        dedupKey: `order:list-${RUN_TAG}-${index}:paid:requester`,
        title: `Notifikasi ${index}`,
        body: `Isi notifikasi ${index}`,
        isRead: index % 5 === 0,
        readAt: index % 5 === 0 ? new Date(baseTime + index * 1000) : null,
        createdAt: new Date(baseTime + index * 1000),
        updatedAt: new Date(baseTime + index * 1000),
      })),
    });

    const firstPage = await listNotificationsForRecipient({
      recipientUserId: REQUESTER_ID,
      recipientRole: "peminta",
      page: 1,
      limit: 20,
    });

    expect(firstPage.data).toHaveLength(20);
    expect(firstPage.data[0]?.title).toBe("Notifikasi 24");
    expect(firstPage.data[0]?.type).toBe("order_paid");
    expect(firstPage.data[0]?.message).toBe("Isi notifikasi 24");
    expect(firstPage.data[0]?.targetPath).toBe("/orders");
    expect(Object.keys(firstPage.data[0] ?? {}).sort()).toEqual([
      "aggregatedCount",
      "createdAt",
      "id",
      "isRead",
      "message",
      "targetPath",
      "title",
      "type",
    ]);
    expect(firstPage.meta).toEqual({
      page: 1,
      limit: 20,
      total: 25,
      totalPages: 2,
      unreadCount: 20,
    });

    const secondPage = await listNotificationsForRecipient({
      recipientUserId: REQUESTER_ID,
      recipientRole: "peminta",
      page: 2,
      limit: 20,
    });
    expect(secondPage.data).toHaveLength(5);
    expect(secondPage.data[0]?.title).toBe("Notifikasi 4");

    const emptyPage = await listNotificationsForRecipient({
      recipientUserId: REQUESTER_ID,
      recipientRole: "peminta",
      page: 3,
      limit: 20,
    });
    expect(emptyPage.data).toEqual([]);
    expect(emptyPage.meta.totalPages).toBe(2);

    const otherUserList = await listNotificationsForRecipient({
      recipientUserId: OTHER_USER_ID,
      recipientRole: "peminta",
      page: 1,
      limit: 20,
    });
    expect(otherUserList.data).toEqual([]);
    expect(otherUserList.meta.total).toBe(0);
  });

  it("serves GET /api/v1/notifications for the session user with latest-first pagination and no-store caching", async () => {
    const prisma = getTestPrisma();

    await prisma.notification.createMany({
      data: [
        {
          recipientUserId: REQUESTER_ID,
          category: "order_paid",
          entityType: "order",
          entityId: orderContext.orderId,
          dedupKey: `order:${RUN_TAG}:api-1`,
          title: "Notifikasi Lama",
          body: "Isi notifikasi lama",
          createdAt: new Date("2026-12-01T00:00:00.000Z"),
          updatedAt: new Date("2026-12-01T00:00:00.000Z"),
        },
        {
          recipientUserId: REQUESTER_ID,
          category: "order_completed",
          entityType: "order",
          entityId: orderContext.orderId,
          dedupKey: `order:${RUN_TAG}:api-2`,
          title: "Notifikasi Baru",
          body: "Isi notifikasi baru",
          createdAt: new Date("2026-12-02T00:00:00.000Z"),
          updatedAt: new Date("2026-12-02T00:00:00.000Z"),
        },
        {
          recipientUserId: OTHER_USER_ID,
          category: "order_paid",
          entityType: "order",
          entityId: orderContext.orderId,
          dedupKey: `order:${RUN_TAG}:api-other`,
          title: "Notifikasi Pengguna Lain",
          body: "Tidak boleh terlihat",
          createdAt: new Date("2026-12-03T00:00:00.000Z"),
          updatedAt: new Date("2026-12-03T00:00:00.000Z"),
        },
      ],
    });

    let sessionUserId: string | null = REQUESTER_ID;
    const { GET } = createNotificationRouteHandler({
      getSessionUserId: () => sessionUserId,
      findRecipient: async (userId) =>
        await prisma.user.findUnique({
          where: { id: userId },
          select: { role: true },
        }),
      listNotifications: notificationService.listForRecipient,
    });

    const response = await GET(
      new Request("http://localhost:3000/api/v1/notifications?page=1&limit=1"),
    );
    const json = (await response.json()) as NotificationListResponse;

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store, private");
    expect(json.data).toHaveLength(1);
    expect(json.data[0]).toMatchObject({
      type: "order_completed",
      title: "Notifikasi Baru",
      message: "Isi notifikasi baru",
      targetPath: "/orders",
      isRead: false,
    });
    expect(Object.keys(json.data[0] ?? {}).sort()).toEqual([
      "aggregatedCount",
      "createdAt",
      "id",
      "isRead",
      "message",
      "targetPath",
      "title",
      "type",
    ]);
    expect(json.meta).toEqual({
      page: 1,
      limit: 1,
      total: 2,
      totalPages: 2,
      unreadCount: 2,
    });

    sessionUserId = null;
    const unauthorizedResponse = await GET(
      new Request("http://localhost:3000/api/v1/notifications"),
    );

    expect(unauthorizedResponse.status).toBe(401);
    expect(unauthorizedResponse.headers.get("Cache-Control")).toBe(
      "no-store, private",
    );
  });

  it("enforces ownership, preserves original read_at on re-read, and is concurrency-safe", async () => {
    const prisma = getTestPrisma();
    const orderId = randomUUID();
    const dedupKey = `order:${orderId}:paid:${REQUESTER_ID}`;
    const notification = await prisma.notification.create({
      data: {
        recipientUserId: REQUESTER_ID,
        category: "order_paid",
        entityType: "order",
        entityId: orderId,
        dedupKey,
        title: "Pembayaran Berhasil",
        body: "Pesanan telah dibayar.",
      },
    });

    const foreignAttempt = await markNotificationReadForRecipient({
      recipientUserId: OTHER_USER_ID,
      notificationId: notification.id,
    }).catch((error: unknown) => error);

    expect(foreignAttempt).toBeInstanceOf(DomainError);
    expect(foreignAttempt).toMatchObject({
      code: "NOT_FOUND",
      httpStatus: 404,
      safeMessage: "Notifikasi tidak ditemukan.",
    });

    const missingAttempt = await markNotificationReadForRecipient({
      recipientUserId: REQUESTER_ID,
      notificationId: randomUUID(),
    }).catch((error: unknown) => error);

    expect(missingAttempt).toMatchObject({
      code: "NOT_FOUND",
      httpStatus: 404,
      safeMessage: "Notifikasi tidak ditemukan.",
    });

    const afterDenied = await prisma.notification.findUniqueOrThrow({
      where: { id: notification.id },
    });
    expect(afterDenied.isRead).toBe(false);
    expect(afterDenied.readAt).toBeNull();

    const firstReadAt = new Date("2026-12-17T09:00:00.000Z");
    const firstRead = await markNotificationReadForRecipient({
      recipientUserId: REQUESTER_ID,
      notificationId: notification.id,
      now: firstReadAt,
    });
    expect(firstRead).toEqual({ updated: true });

    const afterFirstRead = await prisma.notification.findUniqueOrThrow({
      where: { id: notification.id },
    });
    expect(afterFirstRead.isRead).toBe(true);
    expect(afterFirstRead.readAt?.toISOString()).toBe(
      firstReadAt.toISOString(),
    );

    const repeatedRead = await markNotificationReadForRecipient({
      recipientUserId: REQUESTER_ID,
      notificationId: notification.id,
      now: new Date("2026-12-18T09:00:00.000Z"),
    });
    expect(repeatedRead).toEqual({ updated: false });

    const afterRepeatedRead = await prisma.notification.findUniqueOrThrow({
      where: { id: notification.id },
    });
    expect(afterRepeatedRead.readAt?.toISOString()).toBe(
      firstReadAt.toISOString(),
    );

    const concurrentNotification = await prisma.notification.create({
      data: {
        recipientUserId: REQUESTER_ID,
        category: "order_refunded",
        entityType: "order",
        entityId: orderId,
        dedupKey: `order:${orderId}:refunded:${REQUESTER_ID}`,
        title: "Dana Pesanan Dikembalikan",
        body: "Dana pesanan telah dikembalikan.",
      },
    });

    const concurrentResults = await Promise.all([
      markNotificationReadForRecipient({
        recipientUserId: REQUESTER_ID,
        notificationId: concurrentNotification.id,
        now: new Date("2026-12-17T10:00:00.000Z"),
      }),
      markNotificationReadForRecipient({
        recipientUserId: REQUESTER_ID,
        notificationId: concurrentNotification.id,
        now: new Date("2026-12-17T10:00:01.000Z"),
      }),
    ]);

    expect(concurrentResults.filter((result) => result.updated)).toHaveLength(
      1,
    );
    expect(concurrentResults.filter((result) => !result.updated)).toHaveLength(
      1,
    );

    const afterConcurrentRead = await prisma.notification.findUniqueOrThrow({
      where: { id: concurrentNotification.id },
    });
    expect(afterConcurrentRead.isRead).toBe(true);
    expect(afterConcurrentRead.readAt).not.toBeNull();
  });
});
