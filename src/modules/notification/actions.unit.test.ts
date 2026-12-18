import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  headers: vi.fn(),
  getSession: vi.fn(),
  prisma: {
    user: {
      findUnique: vi.fn(),
    },
    notification: {
      updateMany: vi.fn(),
      findUnique: vi.fn(),
    },
  },
}));

vi.mock("next/headers", () => ({
  headers: mocks.headers,
}));

vi.mock("@/lib/auth", () => ({
  auth: {
    api: {
      getSession: mocks.getSession,
    },
  },
}));

vi.mock("@/lib/prisma", () => ({
  prisma: mocks.prisma,
}));

import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
  markNotificationUnreadAction,
} from "./actions";

const VALID_NOTIFICATION_ID = "0193d930-7777-7000-8000-1234567890ab";
const trustedHeaders = new Headers({
  origin: "http://localhost:3000",
  host: "localhost:3000",
});
const untrustedHeaders = new Headers({
  origin: "https://evil.example",
  host: "localhost:3000",
});

const setTrustedRequesterSession = () => {
  mocks.headers.mockResolvedValue(trustedHeaders);
  mocks.getSession.mockResolvedValue({
    user: { id: "user-requester-1" },
  });
  mocks.prisma.user.findUnique.mockResolvedValue({ role: "peminta" });
};

describe("markNotificationReadAction (US-408, SR-035, SR-402-01)", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    setTrustedRequesterSession();
  });

  it("rejects untrusted origins before touching notification data (SR-035)", async () => {
    mocks.headers.mockResolvedValue(untrustedHeaders);

    const result = await markNotificationReadAction({
      notificationId: VALID_NOTIFICATION_ID,
    });

    expect(result).toMatchObject({
      ok: false,
      error: { code: "INVALID_ORIGIN" },
    });
    expect(mocks.prisma.notification.updateMany).not.toHaveBeenCalled();
  });

  it("returns UNAUTHENTICATED when there is no session", async () => {
    mocks.getSession.mockResolvedValue(null);

    const result = await markNotificationReadAction({
      notificationId: VALID_NOTIFICATION_ID,
    });

    expect(result).toMatchObject({
      ok: false,
      error: { code: "UNAUTHENTICATED" },
    });
    expect(mocks.prisma.notification.updateMany).not.toHaveBeenCalled();
  });

  it("rejects invalid UUID and strict-schema extra client fields", async () => {
    const invalidIdResult = await markNotificationReadAction({
      notificationId: "not-a-uuid",
    });

    expect(invalidIdResult).toMatchObject({
      ok: false,
      error: { code: "VALIDATION_ERROR" },
    });

    const forbiddenPayloads = [
      {
        notificationId: VALID_NOTIFICATION_ID,
        recipientUserId: "user-other",
      },
      {
        notificationId: VALID_NOTIFICATION_ID,
        is_read: true,
      },
      {
        notificationId: VALID_NOTIFICATION_ID,
        read_at: "2026-12-17T00:00:00.000Z",
      },
    ];

    for (const payload of forbiddenPayloads) {
      const result = await markNotificationReadAction(
        payload as Parameters<typeof markNotificationReadAction>[0],
      );

      expect(result).toMatchObject({
        ok: false,
        error: { code: "VALIDATION_ERROR" },
      });
    }

    expect(mocks.prisma.notification.updateMany).not.toHaveBeenCalled();
  });

  it("marks an unread notification using only the session user identity", async () => {
    mocks.prisma.notification.updateMany.mockResolvedValue({ count: 1 });

    const result = await markNotificationReadAction({
      notificationId: VALID_NOTIFICATION_ID,
    });

    expect(result).toEqual({
      ok: true,
      data: { updated: true },
    });
    expect(mocks.prisma.notification.updateMany).toHaveBeenCalledWith({
      where: {
        id: VALID_NOTIFICATION_ID,
        recipientUserId: "user-requester-1",
        isRead: false,
      },
      data: {
        isRead: true,
        readAt: expect.any(Date),
      },
    });
    expect(mocks.prisma.notification.findUnique).not.toHaveBeenCalled();
  });

  it("treats re-reading an already-read owned notification as idempotent success", async () => {
    mocks.prisma.notification.updateMany.mockResolvedValue({ count: 0 });
    mocks.prisma.notification.findUnique.mockResolvedValue({
      recipientUserId: "user-requester-1",
    });

    const result = await markNotificationReadAction({
      notificationId: VALID_NOTIFICATION_ID,
    });

    expect(result).toEqual({
      ok: true,
      data: { updated: false },
    });
  });

  it("returns NOT_FOUND for another user's notification without mutating it", async () => {
    mocks.prisma.notification.updateMany.mockResolvedValue({ count: 0 });
    mocks.prisma.notification.findUnique.mockResolvedValue({
      recipientUserId: "user-other",
    });

    const result = await markNotificationReadAction({
      notificationId: VALID_NOTIFICATION_ID,
    });

    expect(result).toMatchObject({
      ok: false,
      error: {
        code: "NOT_FOUND",
        message: "Notifikasi tidak ditemukan.",
      },
    });
    expect(mocks.prisma.notification.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          recipientUserId: "user-requester-1",
        }),
      }),
    );
  });
});

describe("markNotificationUnreadAction", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    setTrustedRequesterSession();
  });

  it("marks an owned notification unread using only the session user identity", async () => {
    mocks.prisma.notification.updateMany.mockResolvedValue({ count: 1 });

    const result = await markNotificationUnreadAction({
      notificationId: VALID_NOTIFICATION_ID,
    });

    expect(result).toEqual({
      ok: true,
      data: { updated: true },
    });
    expect(mocks.prisma.notification.updateMany).toHaveBeenCalledWith({
      where: {
        id: VALID_NOTIFICATION_ID,
        recipientUserId: "user-requester-1",
        isRead: true,
      },
      data: {
        isRead: false,
        readAt: null,
      },
    });
    expect(mocks.prisma.notification.findUnique).not.toHaveBeenCalled();
  });

  it("returns NOT_FOUND for another user's notification", async () => {
    mocks.prisma.notification.updateMany.mockResolvedValue({ count: 0 });
    mocks.prisma.notification.findUnique.mockResolvedValue({
      recipientUserId: "user-other",
    });

    const result = await markNotificationUnreadAction({
      notificationId: VALID_NOTIFICATION_ID,
    });

    expect(result).toMatchObject({
      ok: false,
      error: { code: "NOT_FOUND" },
    });
  });
});

describe("markAllNotificationsReadAction", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    setTrustedRequesterSession();
  });

  it("marks all unread notifications for the session user only", async () => {
    mocks.prisma.notification.updateMany.mockResolvedValue({ count: 3 });

    const result = await markAllNotificationsReadAction({});

    expect(result).toEqual({
      ok: true,
      data: { updatedCount: 3 },
    });
    expect(mocks.prisma.notification.updateMany).toHaveBeenCalledWith({
      where: { recipientUserId: "user-requester-1", isRead: false },
      data: {
        isRead: true,
        readAt: expect.any(Date),
      },
    });
  });

  it("rejects extra fields for the mark-all action", async () => {
    const result = await markAllNotificationsReadAction({
      recipientUserId: "user-other",
    } as unknown as Parameters<typeof markAllNotificationsReadAction>[0]);

    expect(result).toMatchObject({
      ok: false,
      error: { code: "VALIDATION_ERROR" },
    });
    expect(mocks.prisma.notification.updateMany).not.toHaveBeenCalled();
  });
});
