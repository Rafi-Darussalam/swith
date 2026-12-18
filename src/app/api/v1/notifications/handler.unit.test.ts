import { describe, expect, it, vi } from "vitest";

import type { NotificationListResponse } from "@/modules/notification";

import { createNotificationRouteHandler } from "./handler";
import type { NotificationRouteDependencies } from "./handler";

const emptyListResponse: NotificationListResponse = {
  data: [],
  meta: {
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 0,
    unreadCount: 0,
  },
};

const createDeps = (
  overrides?: Partial<NotificationRouteDependencies>,
): NotificationRouteDependencies => ({
  getSessionUserId: () => "user-requester-1",
  findRecipient: () => ({ role: "peminta" }),
  listNotifications: vi.fn(async () => emptyListResponse),
  ...overrides,
});

const request = (url = "http://localhost:3000/api/v1/notifications") =>
  new Request(url);

describe("GET /api/v1/notifications (US-408, SR-402-01, SR-404-01)", () => {
  it("returns 401 with no-store header when the session is missing", async () => {
    const listNotifications = vi.fn();
    const { GET } = createNotificationRouteHandler(
      createDeps({
        getSessionUserId: () => null,
        listNotifications,
      }),
    );

    const response = await GET(request());
    const json = (await response.json()) as {
      error: { code: string; message: string };
    };

    expect(response.status).toBe(401);
    expect(response.headers.get("Cache-Control")).toBe("no-store, private");
    expect(json.error.code).toBe("UNAUTHENTICATED");
    expect(listNotifications).not.toHaveBeenCalled();
  });

  it("returns 401 when the session user no longer exists", async () => {
    const { GET } = createNotificationRouteHandler(
      createDeps({
        findRecipient: () => null,
      }),
    );

    const response = await GET(request());
    const json = (await response.json()) as {
      error: { code: string };
    };

    expect(response.status).toBe(401);
    expect(response.headers.get("Cache-Control")).toBe("no-store, private");
    expect(json.error.code).toBe("UNAUTHENTICATED");
  });

  it("reads the recipient identity from the session and applies default pagination", async () => {
    const listNotifications = vi.fn(async () => ({
      data: [
        {
          id: "notification-1",
          type: "order_paid",
          title: "Pembayaran Berhasil",
          message: "Pesanan telah dibayar.",
          targetPath: "/orders",
          isRead: false,
          createdAt: "2026-12-17T08:00:00.000Z",
          aggregatedCount: 3,
        },
      ],
      meta: {
        page: 1,
        limit: 20,
        total: 1,
        totalPages: 1,
        unreadCount: 1,
      },
    }));
    const findRecipient = vi.fn(() => ({ role: "peminta" as const }));
    const { GET } = createNotificationRouteHandler(
      createDeps({
        getSessionUserId: () => "user-requester-1",
        findRecipient,
        listNotifications,
      }),
    );

    const forgedResponse = await GET(
      request(
        "http://localhost:3000/api/v1/notifications?recipientUserId=user-other",
      ),
    );
    const forgedJson = (await forgedResponse.json()) as {
      error: { code: string };
    };

    expect(forgedResponse.status).toBe(400);
    expect(forgedJson.error.code).toBe("VALIDATION_ERROR");
    expect(listNotifications).not.toHaveBeenCalled();

    const validResponse = await GET(request());
    const json = (await validResponse.json()) as NotificationListResponse;

    expect(validResponse.status).toBe(200);
    expect(validResponse.headers.get("Cache-Control")).toBe(
      "no-store, private",
    );
    expect(findRecipient).toHaveBeenCalledWith("user-requester-1");
    expect(listNotifications).toHaveBeenCalledWith({
      recipientUserId: "user-requester-1",
      recipientRole: "peminta",
      page: 1,
      limit: 20,
    });
    expect(json).toEqual({
      data: [
        {
          id: "notification-1",
          type: "order_paid",
          title: "Pembayaran Berhasil",
          message: "Pesanan telah dibayar.",
          targetPath: "/orders",
          isRead: false,
          createdAt: "2026-12-17T08:00:00.000Z",
          aggregatedCount: 3,
        },
      ],
      meta: {
        page: 1,
        limit: 20,
        total: 1,
        totalPages: 1,
        unreadCount: 1,
      },
    });
  });

  it("accepts explicit valid page and limit and returns empty data past totalPages", async () => {
    const listNotifications = vi.fn(async () => ({
      data: [],
      meta: {
        page: 3,
        limit: 30,
        total: 25,
        totalPages: 1,
        unreadCount: 2,
      },
    }));
    const { GET } = createNotificationRouteHandler(
      createDeps({
        getSessionUserId: () => "user-supplier-1",
        findRecipient: () => ({ role: "pemasok" }),
        listNotifications,
      }),
    );

    const response = await GET(
      request("http://localhost:3000/api/v1/notifications?page=3&limit=30"),
    );
    const json = (await response.json()) as NotificationListResponse;

    expect(response.status).toBe(200);
    expect(listNotifications).toHaveBeenCalledWith({
      recipientUserId: "user-supplier-1",
      recipientRole: "pemasok",
      page: 3,
      limit: 30,
    });
    expect(json.data).toEqual([]);
    expect(json.meta).toEqual({
      page: 3,
      limit: 30,
      total: 25,
      totalPages: 1,
      unreadCount: 2,
    });
  });

  it.each([
    "page=0",
    "page=-1",
    "page=1.5",
    "page=abc",
    "limit=0",
    "limit=31",
    "limit=1.5",
    "limit=abc",
    "page=1&page=2",
    "limit=10&limit=20",
    "unknown=1",
    "__proto__=1",
  ])("returns 400 VALIDATION_ERROR for invalid query %s", async (query) => {
    const listNotifications = vi.fn();
    const { GET } = createNotificationRouteHandler(
      createDeps({ listNotifications }),
    );

    const response = await GET(
      request(`http://localhost:3000/api/v1/notifications?${query}`),
    );
    const json = (await response.json()) as {
      error: { code: string; message: string };
    };

    expect(response.status).toBe(400);
    expect(response.headers.get("Cache-Control")).toBe("no-store, private");
    expect(json.error.code).toBe("VALIDATION_ERROR");
    expect(listNotifications).not.toHaveBeenCalled();
  });

  it("returns generic 500 INTERNAL_ERROR with no-store header when listing fails", async () => {
    const { GET } = createNotificationRouteHandler(
      createDeps({
        listNotifications: vi.fn(async () => {
          throw new Error("database connection details");
        }),
      }),
    );

    const response = await GET(request());
    const json = (await response.json()) as {
      error: { code: string; message: string };
    };

    expect(response.status).toBe(500);
    expect(response.headers.get("Cache-Control")).toBe("no-store, private");
    expect(json.error.code).toBe("INTERNAL_ERROR");
    expect(json.error.message).not.toContain("database");
  });
});
