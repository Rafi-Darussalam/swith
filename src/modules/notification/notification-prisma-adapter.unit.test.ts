import { beforeEach, describe, expect, it, vi } from "vitest";

import { DomainError } from "@/lib/errors";
import type { SecurityLogEntry } from "@/lib/logger";

const mockPrisma = vi.hoisted(() => ({
  notification: {
    createMany: vi.fn(),
    findMany: vi.fn(),
    count: vi.fn(),
    updateMany: vi.fn(),
    findUnique: vi.fn(),
  },
}));

vi.mock("@/lib/prisma", () => ({
  prisma: mockPrisma,
}));

import {
  createNotificationsTx,
  createOrderPendingPaymentNotificationTx,
  createOrderStatusNotificationsTx,
  listNotificationsForRecipient,
  markAllNotificationsReadForRecipient,
  markNotificationReadForRecipient,
} from "./notification-prisma-adapter";
import type { OrderNotificationContext } from "./notification-service";

const orderContext: OrderNotificationContext = {
  orderId: "0193d930-7777-7000-8000-1234567890ab",
  orderCode: "SW-20261217-ABCD",
  listingTitleSnapshot: "Kain Perca Katun",
  requesterUserId: "user-requester-1",
  supplierUserId: "user-supplier-1",
};

const createTxMock = () => {
  const createMany = vi.fn().mockResolvedValue({ count: 1 });

  return {
    createMany,
    tx: { notification: { createMany } },
  };
};

const captureDomainError = async (operation: () => Promise<unknown>) => {
  try {
    await operation();

    return null;
  } catch (error) {
    return error;
  }
};

describe("notification-prisma-adapter persistence", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("inserts notifications atomically with skipDuplicates and normalized text limits", async () => {
    const { createMany, tx } = createTxMock();

    await createNotificationsTx(tx, [
      {
        recipientUserId: "user-1",
        category: "order_paid",
        entityType: "order",
        entityId: orderContext.orderId,
        dedupKey: "order:1:paid:user-1",
        title: "t".repeat(200),
        body: "b".repeat(600),
      },
    ]);

    expect(createMany).toHaveBeenCalledTimes(1);
    expect(createMany).toHaveBeenCalledWith({
      data: [
        {
          recipientUserId: "user-1",
          category: "order_paid",
          entityType: "order",
          entityId: orderContext.orderId,
          dedupKey: "order:1:paid:user-1",
          title: "t".repeat(150),
          body: "b".repeat(500),
        },
      ],
      skipDuplicates: true,
    });
    expect(mockPrisma.notification.findMany).not.toHaveBeenCalled();
    expect(mockPrisma.notification.findUnique).not.toHaveBeenCalled();
  });

  it("does not issue a query for an empty notification list", async () => {
    const { createMany, tx } = createTxMock();

    await createNotificationsTx(tx, []);

    expect(createMany).not.toHaveBeenCalled();
  });

  it("delegates order pending-payment and status notifications to skipDuplicates createMany", async () => {
    const { createMany, tx } = createTxMock();

    await createOrderPendingPaymentNotificationTx(tx, {
      ...orderContext,
      listingUnitSnapshot: "kg",
      quantity: 2,
    });
    await createOrderStatusNotificationsTx(tx, {
      ...orderContext,
      toStatus: "paid",
    });
    await createOrderStatusNotificationsTx(tx, {
      ...orderContext,
      toStatus: "paid",
    });

    expect(createMany).toHaveBeenCalledTimes(3);

    const firstData = createMany.mock.calls[0]?.[0]?.data as Array<{
      dedupKey: string;
    }>;
    expect(firstData[0]?.dedupKey).toBe(
      `order:${orderContext.orderId}:pending_payment:supplier`,
    );

    const paidData = createMany.mock.calls[1]?.[0]?.data as Array<{
      recipientUserId: string;
      dedupKey: string;
    }>;
    expect(paidData.map((item) => item.dedupKey)).toEqual([
      `order:${orderContext.orderId}:paid:${orderContext.requesterUserId}`,
      `order:${orderContext.orderId}:paid:${orderContext.supplierUserId}`,
    ]);
  });
});

describe("notification-prisma-adapter list notifications", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("queries only the recipient's notifications newest-first with pagination metadata", async () => {
    mockPrisma.notification.findMany.mockResolvedValue([
      {
        id: "notification-1",
        category: "order_paid",
        title: "Pesanan Telah Dibayar",
        body: "Pesanan telah dibayar.",
        isRead: false,
        aggregatedCount: 2,
        createdAt: new Date("2026-12-17T08:00:00.000Z"),
      },
    ]);
    mockPrisma.notification.count
      .mockResolvedValueOnce(25)
      .mockResolvedValueOnce(3);

    const result = await listNotificationsForRecipient({
      recipientUserId: "user-requester-1",
      recipientRole: "peminta",
      page: 2,
      limit: 20,
    });

    expect(mockPrisma.notification.findMany).toHaveBeenCalledWith({
      where: { recipientUserId: "user-requester-1" },
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      skip: 20,
      take: 20,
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
    expect(mockPrisma.notification.count).toHaveBeenNthCalledWith(1, {
      where: { recipientUserId: "user-requester-1" },
    });
    expect(mockPrisma.notification.count).toHaveBeenNthCalledWith(2, {
      where: { recipientUserId: "user-requester-1", isRead: false },
    });
    expect(result).toEqual({
      data: [
        {
          id: "notification-1",
          type: "order_paid",
          title: "Pesanan Telah Dibayar",
          message: "Pesanan telah dibayar.",
          targetPath: "/orders",
          isRead: false,
          createdAt: "2026-12-17T08:00:00.000Z",
          aggregatedCount: 2,
        },
      ],
      meta: {
        page: 2,
        limit: 20,
        total: 25,
        totalPages: 2,
        unreadCount: 3,
      },
    });
  });

  it("returns empty data without a risky skip query when page exceeds Prisma Int range", async () => {
    mockPrisma.notification.count
      .mockResolvedValueOnce(2)
      .mockResolvedValueOnce(1);

    const result = await listNotificationsForRecipient({
      recipientUserId: "user-requester-1",
      recipientRole: "peminta",
      page: 100_000_000,
      limit: 30,
    });

    expect(mockPrisma.notification.findMany).not.toHaveBeenCalled();
    expect(result).toEqual({
      data: [],
      meta: {
        page: 100_000_000,
        limit: 30,
        total: 2,
        totalPages: 1,
        unreadCount: 1,
      },
    });
  });

  it("returns zero totalPages and supplier targetPath for an empty or supplier result", async () => {
    mockPrisma.notification.findMany.mockResolvedValueOnce([]);
    mockPrisma.notification.count
      .mockResolvedValueOnce(0)
      .mockResolvedValueOnce(0);

    const emptyResult = await listNotificationsForRecipient({
      recipientUserId: "user-supplier-1",
      recipientRole: "pemasok",
      page: 1,
      limit: 20,
    });

    expect(emptyResult).toEqual({
      data: [],
      meta: {
        page: 1,
        limit: 20,
        total: 0,
        totalPages: 0,
        unreadCount: 0,
      },
    });

    mockPrisma.notification.findMany.mockResolvedValueOnce([
      {
        id: "notification-2",
        category: "order_paid",
        title: "Pesanan Telah Dibayar",
        body: "Pesanan telah dibayar.",
        isRead: true,
        aggregatedCount: 1,
        createdAt: new Date("2026-12-17T08:00:00.000Z"),
      },
    ]);
    mockPrisma.notification.count
      .mockResolvedValueOnce(1)
      .mockResolvedValueOnce(0);

    const supplierResult = await listNotificationsForRecipient({
      recipientUserId: "user-supplier-1",
      recipientRole: "pemasok",
      page: 1,
      limit: 20,
    });

    expect(supplierResult.data[0]?.targetPath).toBe("/supplier/orders");
  });
});

describe("notification-prisma-adapter mark read", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("marks an unread owned notification as read with readAt", async () => {
    const readAt = new Date("2026-12-17T08:30:00.000Z");
    mockPrisma.notification.updateMany.mockResolvedValue({ count: 1 });

    const result = await markNotificationReadForRecipient({
      recipientUserId: "user-requester-1",
      notificationId: "notification-1",
      now: readAt,
    });

    expect(result).toEqual({ updated: true });
    expect(mockPrisma.notification.updateMany).toHaveBeenCalledWith({
      where: {
        id: "notification-1",
        recipientUserId: "user-requester-1",
        isRead: false,
      },
      data: {
        isRead: true,
        readAt,
      },
    });
    expect(mockPrisma.notification.findUnique).not.toHaveBeenCalled();
  });

  it("is idempotent when the owner re-reads and preserves the original readAt", async () => {
    const originalReadAt = new Date("2026-12-17T08:30:00.000Z");
    const state = {
      isRead: false,
      readAt: null as Date | null,
    };

    mockPrisma.notification.updateMany.mockImplementation(
      async ({
        where,
        data,
      }: {
        where: { isRead: boolean };
        data: { readAt: Date };
      }) => {
        if (where.isRead === false && !state.isRead) {
          state.isRead = true;
          state.readAt = data.readAt;

          return { count: 1 };
        }

        return { count: 0 };
      },
    );
    mockPrisma.notification.findUnique.mockResolvedValue({
      recipientUserId: "user-requester-1",
    });

    const first = await markNotificationReadForRecipient({
      recipientUserId: "user-requester-1",
      notificationId: "notification-1",
      now: originalReadAt,
    });
    const second = await markNotificationReadForRecipient({
      recipientUserId: "user-requester-1",
      notificationId: "notification-1",
      now: new Date("2026-12-18T09:00:00.000Z"),
    });

    expect(first).toEqual({ updated: true });
    expect(second).toEqual({ updated: false });
    expect(mockPrisma.notification.updateMany).toHaveBeenCalledTimes(2);
    expect(mockPrisma.notification.updateMany).toHaveBeenNthCalledWith(2, {
      where: {
        id: "notification-1",
        recipientUserId: "user-requester-1",
        isRead: false,
      },
      data: {
        isRead: true,
        readAt: new Date("2026-12-18T09:00:00.000Z"),
      },
    });
    expect(state.readAt).toEqual(originalReadAt);
  });

  it("is concurrency-safe when two mark-read requests race", async () => {
    const state = {
      isRead: false,
      readAt: null as Date | null,
    };

    mockPrisma.notification.updateMany.mockImplementation(
      async ({ data }: { data: { readAt: Date } }) => {
        if (!state.isRead) {
          state.isRead = true;
          state.readAt = data.readAt;

          return { count: 1 };
        }

        return { count: 0 };
      },
    );
    mockPrisma.notification.findUnique.mockResolvedValue({
      recipientUserId: "user-requester-1",
    });

    const results = await Promise.all([
      markNotificationReadForRecipient({
        recipientUserId: "user-requester-1",
        notificationId: "notification-1",
        now: new Date("2026-12-17T08:30:00.000Z"),
      }),
      markNotificationReadForRecipient({
        recipientUserId: "user-requester-1",
        notificationId: "notification-1",
        now: new Date("2026-12-17T08:30:01.000Z"),
      }),
    ]);

    expect(results.filter((item) => item.updated)).toHaveLength(1);
    expect(results.filter((item) => !item.updated)).toHaveLength(1);
    expect(state.readAt).not.toBeNull();
  });

  it("rejects foreign and missing notifications identically with NOT_FOUND and logs denial", async () => {
    const loggedEntries: SecurityLogEntry[] = [];
    const logEvent = (entry: SecurityLogEntry) => {
      loggedEntries.push(entry);
    };

    mockPrisma.notification.updateMany.mockResolvedValue({ count: 0 });

    mockPrisma.notification.findUnique.mockResolvedValueOnce({
      recipientUserId: "another-user",
    });

    const foreignError = await captureDomainError(() =>
      markNotificationReadForRecipient({
        recipientUserId: "user-requester-1",
        notificationId: "notification-foreign",
        logEvent,
        requestId: "req-1",
      }),
    );

    mockPrisma.notification.findUnique.mockResolvedValueOnce(null);

    const missingError = await captureDomainError(() =>
      markNotificationReadForRecipient({
        recipientUserId: "user-requester-1",
        notificationId: "notification-missing",
        logEvent,
        requestId: "req-2",
      }),
    );

    expect(foreignError).toBeInstanceOf(DomainError);
    expect(missingError).toBeInstanceOf(DomainError);
    expect(foreignError).toMatchObject({
      code: "NOT_FOUND",
      httpStatus: 404,
      safeMessage: "Notifikasi tidak ditemukan.",
    });
    expect(missingError).toMatchObject({
      code: "NOT_FOUND",
      httpStatus: 404,
      safeMessage: "Notifikasi tidak ditemukan.",
    });
    expect(loggedEntries).toHaveLength(2);
    expect(loggedEntries[0]).toMatchObject({
      component: "notification",
      actorId: "user-requester-1",
      event: "notification.mark_read.not_found_or_not_owner",
      outcome: "denied",
      requestId: "req-1",
    });
  });

  it("marks all unread notifications for the recipient as read", async () => {
    mockPrisma.notification.updateMany.mockResolvedValue({ count: 4 });

    const result = await markAllNotificationsReadForRecipient("user-1");

    expect(result).toEqual({ updatedCount: 4 });
    expect(mockPrisma.notification.updateMany).toHaveBeenCalledWith({
      where: { recipientUserId: "user-1", isRead: false },
      data: {
        isRead: true,
        readAt: expect.any(Date),
      },
    });
  });
});
