import { describe, expect, it, vi } from "vitest";

import { createNotificationRouteHandler } from "./handler";

const createDependencies = () => ({
  getSessionUserId: vi.fn<() => string | null>(() => "user-1"),
  findRecipient: vi.fn(() => ({ role: "peminta" as const })),
  listNotifications: vi.fn(async () => ({
    data: [],
    meta: {
      page: 1,
      limit: 20,
      total: 0,
      totalPages: 0,
      unreadCount: 0,
    },
  })),
});

describe("GET /api/v1/notifications", () => {
  it("requires an authenticated session and disables caching", async () => {
    const dependencies = createDependencies();
    dependencies.getSessionUserId.mockReturnValue(null);
    const { GET } = createNotificationRouteHandler(dependencies);

    const response = await GET(
      new Request("https://swith.example/api/v1/notifications"),
    );

    expect(response.status).toBe(401);
    expect(response.headers.get("Cache-Control")).toBe("no-store, private");
  });

  it("rejects unknown and duplicate query parameters", async () => {
    const dependencies = createDependencies();
    const { GET } = createNotificationRouteHandler(dependencies);

    const unknown = await GET(
      new Request("https://swith.example/api/v1/notifications?offset=2"),
    );
    const duplicate = await GET(
      new Request("https://swith.example/api/v1/notifications?page=1&page=2"),
    );

    expect(unknown.status).toBe(400);
    expect(duplicate.status).toBe(400);
  });

  it("defaults pagination and returns a private no-store response", async () => {
    const dependencies = createDependencies();
    const { GET } = createNotificationRouteHandler(dependencies);

    const response = await GET(
      new Request("https://swith.example/api/v1/notifications"),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store, private");
    expect(dependencies.listNotifications).toHaveBeenCalledWith({
      recipientUserId: "user-1",
      page: 1,
      limit: 20,
    });
  });

  it("enforces the 1–30 limit boundary", async () => {
    const dependencies = createDependencies();
    const { GET } = createNotificationRouteHandler(dependencies);

    const invalid = await GET(
      new Request("https://swith.example/api/v1/notifications?limit=31"),
    );
    const valid = await GET(
      new Request("https://swith.example/api/v1/notifications?limit=30"),
    );

    expect(invalid.status).toBe(400);
    expect(valid.status).toBe(200);
  });
});
