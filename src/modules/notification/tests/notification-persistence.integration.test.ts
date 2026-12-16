import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  disconnectTestPrisma,
  getTestPrisma,
} from "../../../../test/helpers/db";
import { createFreeRequestIncomingNotification } from "../notification-prisma-adapter";

const RUN_TAG = randomUUID().slice(0, 8);
const RECIPIENT_USER_ID = "notif-supplier-" + RUN_TAG;

describe("Notification persistence (PostgreSQL, US504)", () => {
  beforeAll(async () => {
    await getTestPrisma().user.create({
      data: {
        id: RECIPIENT_USER_ID,
        name: "Notification Supplier",
        email: "notification-" + RUN_TAG + "@example.test",
        role: "pemasok",
      },
    });
  });

  afterAll(async () => {
    const prisma = getTestPrisma();
    await prisma.notification.deleteMany({
      where: { recipientUserId: RECIPIENT_USER_ID },
    });
    await prisma.user.deleteMany({ where: { id: RECIPIENT_USER_ID } });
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

  it("increments concurrent incoming requests without losing updates", async () => {
    const prisma = getTestPrisma();
    const listingId = randomUUID();
    const totalRequests = 12;

    await Promise.all(
      Array.from(
        { length: totalRequests },
        async (_, index) =>
          await prisma.$transaction(
            async (tx) =>
              await createFreeRequestIncomingNotification(tx, {
                recipientUserId: RECIPIENT_USER_ID,
                listingId,
                listingTitleSnapshot: "Notification concurrency fixture",
                createdAt: new Date(Date.now() + index),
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
