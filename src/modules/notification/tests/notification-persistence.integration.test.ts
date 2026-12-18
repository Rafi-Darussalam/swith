import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  disconnectTestPrisma,
  getTestPrisma,
} from "../../../../test/helpers/db";
import {
  createFreeRequestIncomingNotification,
  listNotificationsForRecipient,
  markAllNotificationsReadForRecipient,
  markNotificationReadForRecipient,
} from "../notification-prisma-adapter";

const RUN_TAG = randomUUID().slice(0, 8);
const RECIPIENT_USER_ID = "notif-supplier-" + RUN_TAG;
const OTHER_RECIPIENT_USER_ID = "notif-other-" + RUN_TAG;

describe("Notification persistence (PostgreSQL, US504)", () => {
  beforeAll(async () => {
    await getTestPrisma().user.createMany({
      data: [
        {
          id: RECIPIENT_USER_ID,
          name: "Notification Supplier",
          email: "notification-" + RUN_TAG + "@example.test",
          role: "pemasok",
        },
        {
          id: OTHER_RECIPIENT_USER_ID,
          name: "Other Notification Supplier",
          email: "notification-other-" + RUN_TAG + "@example.test",
          role: "pemasok",
        },
      ],
    });
  });

  afterAll(async () => {
    const prisma = getTestPrisma();
    await prisma.notification.deleteMany({
      where: {
        recipientUserId: { in: [RECIPIENT_USER_ID, OTHER_RECIPIENT_USER_ID] },
      },
    });
    await prisma.user.deleteMany({
      where: { id: { in: [RECIPIENT_USER_ID, OTHER_RECIPIENT_USER_ID] } },
    });
    await disconnectTestPrisma();
  });

  it("creates an incoming notification with an initial aggregate count of one", async () => {
    const prisma = getTestPrisma();
    const listingId = randomUUID();

    await prisma.$transaction(
      async (tx) =>
        await createFreeRequestIncomingNotification(tx, {
          recipientUserId: RECIPIENT_USER_ID,
          listingId,
          listingTitleSnapshot: "Initial count fixture",
          createdAt: new Date(),
        }),
    );

    const row = await prisma.notification.findFirstOrThrow({
      where: { recipientUserId: RECIPIENT_USER_ID, entityId: listingId },
    });

    expect(row.aggregatedCount).toBe(1);
  });

  it("enforces one unread incoming notification per recipient and listing", async () => {
    const prisma = getTestPrisma();
    const listingId = randomUUID();
    const createIncomingNotification = (isRead: boolean) =>
      prisma.notification.create({
        data: {
          recipientUserId: RECIPIENT_USER_ID,
          category: "free_request_incoming",
          entityType: "listing",
          entityId: listingId,
          title: "Permintaan Baru",
          body: "Ada permintaan baru.",
          aggregatedCount: 1,
          isRead,
          readAt: isRead ? new Date() : null,
        },
      });

    await createIncomingNotification(false);
    await expect(createIncomingNotification(false)).rejects.toMatchObject({
      code: "P2002",
    });

    await expect(createIncomingNotification(true)).resolves.toMatchObject({
      isRead: true,
      entityId: listingId,
    });

    const rows = await prisma.notification.findMany({
      where: {
        recipientUserId: RECIPIENT_USER_ID,
        category: "free_request_incoming",
        entityId: listingId,
      },
    });
    expect(rows).toHaveLength(2);
    expect(rows.filter((row) => !row.isRead)).toHaveLength(1);
    expect(rows.filter((row) => row.isRead)).toHaveLength(1);
  });

  it("increments concurrent incoming requests without losing updates", async () => {
    const prisma = getTestPrisma();
    const listingId = randomUUID();
    const totalRequests = 12;

    const originalCreatedAt = new Date(Date.now() + 10_000);
    const latestUpdatedAt = new Date(
      originalCreatedAt.getTime() + (totalRequests - 1) * 1_000,
    );

    await prisma.$transaction(
      async (tx) =>
        await createFreeRequestIncomingNotification(tx, {
          recipientUserId: RECIPIENT_USER_ID,
          listingId,
          listingTitleSnapshot: "Notification concurrency fixture",
          createdAt: originalCreatedAt,
        }),
    );

    await Promise.all(
      Array.from(
        { length: totalRequests - 1 },
        async (_, index) =>
          await prisma.$transaction(
            async (tx) =>
              await createFreeRequestIncomingNotification(tx, {
                recipientUserId: RECIPIENT_USER_ID,
                listingId,
                listingTitleSnapshot: "Notification concurrency fixture",
                createdAt: new Date(
                  originalCreatedAt.getTime() + (index + 1) * 1_000,
                ),
              }),
          ),
      ),
    );

    const rows = await prisma.notification.findMany({
      where: {
        recipientUserId: RECIPIENT_USER_ID,
        category: "free_request_incoming",
        entityId: listingId,
        isRead: false,
      },
    });

    expect(rows).toHaveLength(1);
    expect(rows[0]?.aggregatedCount).toBe(totalRequests);
    expect(rows[0]?.createdAt).toEqual(originalCreatedAt);
    expect(rows[0]?.updatedAt).toEqual(latestUpdatedAt);
  });

  it("does not reuse an incoming notification after it has been read", async () => {
    const prisma = getTestPrisma();
    const listingId = randomUUID();

    await prisma.$transaction(
      async (tx) =>
        await createFreeRequestIncomingNotification(tx, {
          recipientUserId: RECIPIENT_USER_ID,
          listingId,
          listingTitleSnapshot: "Read notification fixture",
          createdAt: new Date(),
        }),
    );
    await prisma.notification.updateMany({
      where: {
        recipientUserId: RECIPIENT_USER_ID,
        entityId: listingId,
        category: "free_request_incoming",
      },
      data: { isRead: true, readAt: new Date() },
    });
    await prisma.$transaction(
      async (tx) =>
        await createFreeRequestIncomingNotification(tx, {
          recipientUserId: RECIPIENT_USER_ID,
          listingId,
          listingTitleSnapshot: "Read notification fixture",
          createdAt: new Date(),
        }),
    );

    const rows = await prisma.notification.findMany({
      where: {
        recipientUserId: RECIPIENT_USER_ID,
        entityId: listingId,
        category: "free_request_incoming",
      },
      orderBy: { createdAt: "asc" },
    });

    expect(rows).toHaveLength(2);
    expect(rows[0]?.isRead).toBe(true);
    expect(rows[1]?.isRead).toBe(false);
    expect(rows[1]?.aggregatedCount).toBe(1);
  });

  it("keeps unread aggregation independent between listings", async () => {
    const prisma = getTestPrisma();
    const listingIds = [randomUUID(), randomUUID()];

    await Promise.all(
      listingIds.map(
        async (listingId) =>
          await prisma.$transaction(
            async (tx) =>
              await createFreeRequestIncomingNotification(tx, {
                recipientUserId: RECIPIENT_USER_ID,
                listingId,
                listingTitleSnapshot: "Independent listing fixture",
                createdAt: new Date(),
              }),
          ),
      ),
    );

    const rows = await prisma.notification.findMany({
      where: {
        recipientUserId: RECIPIENT_USER_ID,
        category: "free_request_incoming",
        entityId: { in: listingIds },
        isRead: false,
      },
    });

    expect(rows).toHaveLength(2);
    expect(rows.every((row) => row.aggregatedCount === 1)).toBe(true);
  });

  it("lists only the current recipient's fields and counts unread rows across pagination", async () => {
    const prisma = getTestPrisma();
    await prisma.notification.deleteMany({
      where: {
        recipientUserId: { in: [RECIPIENT_USER_ID, OTHER_RECIPIENT_USER_ID] },
      },
    });

    const olderAt = new Date("2026-12-16T02:00:00.000Z");
    const newerAt = new Date("2026-12-16T03:00:00.000Z");
    await prisma.notification.createMany({
      data: [
        {
          recipientUserId: RECIPIENT_USER_ID,
          category: "free_request_incoming",
          entityType: "listing",
          entityId: randomUUID(),
          title: "Permintaan Baru",
          body: "Ada permintaan baru.",
          aggregatedCount: 4,
          isRead: false,
          createdAt: olderAt,
          updatedAt: newerAt,
        },
        {
          recipientUserId: RECIPIENT_USER_ID,
          category: "free_request_approved",
          entityType: "free_request",
          entityId: randomUUID(),
          dedupKey: "notification-list-approved-" + RUN_TAG,
          title: "Permintaan Disetujui",
          body: "Permintaan disetujui.",
          aggregatedCount: 1,
          isRead: true,
          readAt: newerAt,
          createdAt: olderAt,
          updatedAt: olderAt,
        },
        {
          recipientUserId: OTHER_RECIPIENT_USER_ID,
          category: "free_request_rejected",
          entityType: "free_request",
          entityId: randomUUID(),
          dedupKey: "notification-list-other-" + RUN_TAG,
          title: "Permintaan Ditolak",
          body: "Permintaan ditolak.",
          aggregatedCount: 1,
          isRead: false,
          createdAt: newerAt,
          updatedAt: newerAt,
        },
      ],
    });

    const page = await listNotificationsForRecipient({
      recipientUserId: RECIPIENT_USER_ID,
      page: 2,
      limit: 1,
    });

    expect(page.meta).toEqual({
      page: 2,
      limit: 1,
      total: 2,
      totalPages: 2,
      unreadCount: 1,
    });
    expect(page.data).toHaveLength(1);
    expect(page.data[0]).toMatchObject({
      type: "free_request_approved",
      message: "Permintaan disetujui.",
      aggregatedCount: 1,
      isRead: true,
    });
    expect(Object.keys(page.data[0] ?? {}).sort()).toEqual([
      "aggregatedCount",
      "createdAt",
      "id",
      "isRead",
      "message",
      "targetPath",
      "title",
      "type",
    ]);
    const beyondLastPage = await listNotificationsForRecipient({
      recipientUserId: RECIPIENT_USER_ID,
      page: 5,
      limit: 1,
    });
    expect(beyondLastPage.data).toHaveLength(0);
    expect(beyondLastPage.meta.total).toBe(2);
    expect(beyondLastPage.meta.unreadCount).toBe(1);
  });

  it("restricts mark-one to the recipient and makes repeated reads idempotent", async () => {
    const prisma = getTestPrisma();
    await prisma.notification.deleteMany({
      where: {
        recipientUserId: { in: [RECIPIENT_USER_ID, OTHER_RECIPIENT_USER_ID] },
      },
    });

    const notification = await prisma.notification.create({
      data: {
        recipientUserId: OTHER_RECIPIENT_USER_ID,
        category: "free_request_approved",
        entityType: "free_request",
        entityId: randomUUID(),
        dedupKey: "notification-mark-one-" + RUN_TAG,
        title: "Permintaan Disetujui",
        body: "Permintaan disetujui.",
        aggregatedCount: 1,
        isRead: false,
      },
    });

    await expect(
      markNotificationReadForRecipient({
        recipientUserId: RECIPIENT_USER_ID,
        notificationId: notification.id,
      }),
    ).rejects.toMatchObject({
      code: "NOT_FOUND",
      httpStatus: 404,
      safeMessage: "Notifikasi tidak ditemukan.",
    });

    const afterForeignAttempt = await prisma.notification.findUniqueOrThrow({
      where: { id: notification.id },
    });
    expect(afterForeignAttempt.isRead).toBe(false);
    expect(afterForeignAttempt.readAt).toBeNull();

    await expect(
      markNotificationReadForRecipient({
        recipientUserId: OTHER_RECIPIENT_USER_ID,
        notificationId: notification.id,
      }),
    ).resolves.toEqual({ updated: true });
    await expect(
      markNotificationReadForRecipient({
        recipientUserId: OTHER_RECIPIENT_USER_ID,
        notificationId: notification.id,
      }),
    ).resolves.toEqual({ updated: false });

    const afterOwnRead = await prisma.notification.findUniqueOrThrow({
      where: { id: notification.id },
    });
    expect(afterOwnRead.isRead).toBe(true);
    expect(afterOwnRead.readAt).toBeInstanceOf(Date);
  });

  it("marks all only for the current recipient and repeated calls are safe", async () => {
    const prisma = getTestPrisma();
    await prisma.notification.deleteMany({
      where: {
        recipientUserId: { in: [RECIPIENT_USER_ID, OTHER_RECIPIENT_USER_ID] },
      },
    });

    await prisma.notification.createMany({
      data: [
        ...Array.from({ length: 2 }, (_, index) => ({
          recipientUserId: RECIPIENT_USER_ID,
          category: "free_request_approved",
          entityType: "free_request" as const,
          entityId: randomUUID(),
          dedupKey: "notification-mark-all-" + RUN_TAG + "-" + index,
          title: "Permintaan Disetujui",
          body: "Permintaan disetujui.",
          aggregatedCount: 1,
          isRead: false,
        })),
        {
          recipientUserId: OTHER_RECIPIENT_USER_ID,
          category: "free_request_approved",
          entityType: "free_request" as const,
          entityId: randomUUID(),
          dedupKey: "notification-mark-all-other-" + RUN_TAG,
          title: "Permintaan Disetujui",
          body: "Permintaan disetujui.",
          aggregatedCount: 1,
          isRead: false,
        },
      ],
    });

    await expect(
      markAllNotificationsReadForRecipient(RECIPIENT_USER_ID),
    ).resolves.toEqual({ updatedCount: 2 });
    await expect(
      markAllNotificationsReadForRecipient(RECIPIENT_USER_ID),
    ).resolves.toEqual({ updatedCount: 0 });

    const [ownUnread, otherUnread] = await Promise.all([
      prisma.notification.count({
        where: { recipientUserId: RECIPIENT_USER_ID, isRead: false },
      }),
      prisma.notification.count({
        where: { recipientUserId: OTHER_RECIPIENT_USER_ID, isRead: false },
      }),
    ]);
    expect(ownUnread).toBe(0);
    expect(otherUnread).toBe(1);
    const ownRows = await prisma.notification.findMany({
      where: { recipientUserId: RECIPIENT_USER_ID },
    });
    expect(ownRows).toHaveLength(2);
    expect(
      ownRows.every((row) => row.isRead && row.readAt instanceof Date),
    ).toBe(true);
  });

  it("rolls back notification writes with the surrounding transaction", async () => {
    const prisma = getTestPrisma();
    const listingId = randomUUID();

    await expect(
      prisma.$transaction(async (tx) => {
        await createFreeRequestIncomingNotification(tx, {
          recipientUserId: RECIPIENT_USER_ID,
          listingId,
          listingTitleSnapshot: "Notification rollback fixture",
          createdAt: new Date(),
        });
        throw new Error("force rollback");
      }),
    ).rejects.toThrow("force rollback");

    const count = await prisma.notification.count({
      where: {
        recipientUserId: RECIPIENT_USER_ID,
        category: "free_request_incoming",
        entityId: listingId,
      },
    });

    expect(count).toBe(0);
  });
});
