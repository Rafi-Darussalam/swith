import { describe, expect, it } from "vitest";

import {
  buildFreeRequestIncomingNotification,
  buildFreeRequestStatusNotification,
  getSafeNotificationTargetPath,
  mapNotificationCategoryToType,
  toNotificationListItem,
} from "./notification-service";

describe("notification service (US504)", () => {
  it("maps the persisted category to the API type vocabulary", () => {
    expect(mapNotificationCategoryToType("free_request_incoming")).toBe(
      "free_request_incoming",
    );
  });

  it("builds a deterministic deduplication key for each requester transition", () => {
    const statuses = [
      "approved",
      "rejected",
      "expired",
      "cancelled_by_supplier",
    ] as const;

    for (const status of statuses) {
      const content = buildFreeRequestStatusNotification({
        freeRequestId: "free-request-1",
        listingTitleSnapshot: "Kain perca",
        status,
      });

      expect(content.dedupKey).toBe("free_request:free-request-1:" + status);
    }
  });

  it("keeps free-form rejection details out of notification content", () => {
    const content = buildFreeRequestStatusNotification({
      freeRequestId: "free-request-1",
      listingTitleSnapshot: "Kain perca",
      status: "rejected",
    });

    expect(content.body).toBe(
      'Permintaan Anda untuk barang "Kain perca" telah ditolak.',
    );
    expect(content.body).not.toContain("6281234567890");
  });

  it("generates plain-text content without contact snapshots", () => {
    const content = buildFreeRequestStatusNotification({
      freeRequestId: "free-request-1",
      listingTitleSnapshot: "<script>alert(1)</script>",
      status: "approved",
    });

    expect(content.body).toContain("<script>alert(1)</script>");
    expect(content.body).not.toContain("6281234567890");
  });

  it("aggregates new incoming requests without embedding requester details", () => {
    expect(buildFreeRequestIncomingNotification("Kain perca")).toEqual({
      category: "free_request_incoming",
      title: "Permintaan Baru",
      body: 'Ada permintaan baru untuk barang "Kain perca".',
    });
  });

  it("uses only registered internal target paths", () => {
    expect(getSafeNotificationTargetPath("free_request_incoming")).toBe(
      "/supplier/listings",
    );
    expect(getSafeNotificationTargetPath("free_request_approved")).toBe("/");
    expect(getSafeNotificationTargetPath("https://attacker.example")).toBe("/");
  });

  it("maps database body to the API message field explicitly", () => {
    const result = toNotificationListItem({
      id: "notification-1",
      category: "free_request_approved",
      title: "Permintaan Disetujui",
      body: "Permintaan telah disetujui.",
      aggregatedCount: 3,
      isRead: false,
      createdAt: new Date("2026-12-16T03:00:00.000Z"),
    });

    expect(result).toEqual({
      id: "notification-1",
      type: "free_request_approved",
      title: "Permintaan Disetujui",
      message: "Permintaan telah disetujui.",
      aggregatedCount: 3,
      targetPath: "/",
      isRead: false,
      createdAt: "2026-12-16T03:00:00.000Z",
    });
    expect(result).not.toHaveProperty("entityId");
  });
});
