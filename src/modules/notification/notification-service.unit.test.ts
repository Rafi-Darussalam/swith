import { describe, expect, it } from "vitest";

import {
  NOTIFICATION_BODY_MAX_LENGTH,
  NOTIFICATION_TITLE_MAX_LENGTH,
  buildDisputeDecidedNotifications,
  buildFreeRequestIncomingNotification,
  buildFreeRequestStatusNotification,
  buildLatePaymentReceivedNotification,
  buildLatePaymentRefundSucceededNotification,
  buildOrderEventDedupKey,
  buildOrderPendingPaymentDedupKey,
  buildOrderPendingPaymentNotification,
  buildOrderStatusDedupKey,
  buildOrderStatusNotifications,
  buildPayoutReversedNotification,
  buildRefundSucceededNotification,
  getSafeNotificationTargetPath,
  normalizeNotificationCreateData,
  toNotificationListItem,
} from "./notification-service";
import type { OrderNotificationContext } from "./notification-service";

const orderContext: OrderNotificationContext = {
  orderId: "0193d930-7777-7000-8000-1234567890ab",
  orderCode: "SW-20261217-ABCD",
  listingTitleSnapshot: "Kain Perca Katun",
  requesterUserId: "user-requester-1",
  supplierUserId: "user-supplier-1",
};

describe("notification-service order notification builders", () => {
  it("builds standardized dedup keys for new orders and status changes", () => {
    expect(buildOrderPendingPaymentDedupKey(orderContext.orderId)).toBe(
      `order:${orderContext.orderId}:pending_payment:supplier`,
    );
    expect(
      buildOrderStatusDedupKey({
        orderId: orderContext.orderId,
        toStatus: "paid",
        recipientUserId: orderContext.requesterUserId,
      }),
    ).toBe(`order:${orderContext.orderId}:paid:user-requester-1`);
    expect(
      buildOrderStatusDedupKey({
        orderId: orderContext.orderId,
        toStatus: "refunded",
        recipientUserId: orderContext.supplierUserId,
      }),
    ).toBe(`order:${orderContext.orderId}:refunded:user-supplier-1`);
    expect(
      buildOrderEventDedupKey({
        orderId: orderContext.orderId,
        event: "dispute_decided",
        recipient: "requester",
      }),
    ).toBe(`order:${orderContext.orderId}:dispute_decided:requester`);
  });

  it("builds supplier pending-payment notification with safe plain-text content", () => {
    const notification = buildOrderPendingPaymentNotification({
      ...orderContext,
      listingTitleSnapshot: '<script>alert(1)</script> "Kain"',
      listingUnitSnapshot: "kg",
      quantity: 3,
    });

    expect(notification).toMatchObject({
      recipientUserId: orderContext.supplierUserId,
      category: "order_pending_payment",
      entityType: "order",
      entityId: orderContext.orderId,
      dedupKey: `order:${orderContext.orderId}:pending_payment:supplier`,
      title: "Pesanan Baru Masuk",
    });
    expect(notification.body).toContain("<script>alert(1)</script>");
    expect(notification.body).toContain("(3 kg)");
    expect(notification.body).not.toContain("62812");
  });

  it("builds status-change notifications for both participants with recipient-scoped keys", () => {
    const statuses = [
      "paid",
      "cancelled",
      "disputed",
      "completed",
      "refunded",
    ] as const;

    for (const status of statuses) {
      const notifications = buildOrderStatusNotifications({
        ...orderContext,
        toStatus: status,
      });

      expect(notifications).toHaveLength(2);

      const requesterNotification = notifications.find(
        (item) => item.recipientUserId === orderContext.requesterUserId,
      );
      const supplierNotification = notifications.find(
        (item) => item.recipientUserId === orderContext.supplierUserId,
      );

      expect(requesterNotification).toMatchObject({
        category: `order_${status}`,
        entityType: "order",
        entityId: orderContext.orderId,
        dedupKey: `order:${orderContext.orderId}:${status}:${orderContext.requesterUserId}`,
      });
      expect(supplierNotification).toMatchObject({
        category: `order_${status}`,
        entityType: "order",
        entityId: orderContext.orderId,
        dedupKey: `order:${orderContext.orderId}:${status}:${orderContext.supplierUserId}`,
      });
    }
  });

  it("supports custom titles and bodies for expiry cancellation notifications", () => {
    const notifications = buildOrderStatusNotifications({
      ...orderContext,
      toStatus: "cancelled",
      title: "Pesanan Dibatalkan Otomatis",
      requesterBody: "Pesanan kedaluwarsa.",
      supplierBody: "Pesanan kedaluwarsa dan stok dikembalikan.",
    });

    expect(notifications[0]).toMatchObject({
      title: "Pesanan Dibatalkan Otomatis",
      body: "Pesanan kedaluwarsa.",
    });
    expect(notifications[1]).toMatchObject({
      title: "Pesanan Dibatalkan Otomatis",
      body: "Pesanan kedaluwarsa dan stok dikembalikan.",
    });
  });

  it("truncates long titles and bodies to database limits", () => {
    const notifications = buildOrderStatusNotifications({
      ...orderContext,
      listingTitleSnapshot: "x".repeat(1000),
      toStatus: "paid",
      title: "t".repeat(NOTIFICATION_TITLE_MAX_LENGTH + 50),
    });

    for (const notification of notifications) {
      expect(notification.title.length).toBeLessThanOrEqual(
        NOTIFICATION_TITLE_MAX_LENGTH,
      );
      expect(notification.body.length).toBeLessThanOrEqual(
        NOTIFICATION_BODY_MAX_LENGTH,
      );
    }

    const pending = buildOrderPendingPaymentNotification({
      ...orderContext,
      listingTitleSnapshot: "x".repeat(1000),
      listingUnitSnapshot: "y".repeat(100),
      quantity: 1,
    });

    expect(pending.body.length).toBeLessThanOrEqual(
      NOTIFICATION_BODY_MAX_LENGTH,
    );
  });

  it("builds event notifications for late payments, refunds, disputes, and payout reversal", () => {
    const latePayment = buildLatePaymentReceivedNotification(orderContext);
    expect(latePayment).toMatchObject({
      recipientUserId: orderContext.requesterUserId,
      category: "order_late_payment_refund",
      dedupKey: `order:${orderContext.orderId}:late_paid:requester`,
    });

    const lateRefund =
      buildLatePaymentRefundSucceededNotification(orderContext);
    expect(lateRefund).toMatchObject({
      recipientUserId: orderContext.requesterUserId,
      category: "order_refunded",
      dedupKey: `order:${orderContext.orderId}:late_refund_succeeded:requester`,
    });

    const refund = buildRefundSucceededNotification(orderContext);
    expect(refund).toMatchObject({
      recipientUserId: orderContext.requesterUserId,
      category: "order_refunded",
      dedupKey: `order:${orderContext.orderId}:refund_succeeded:requester`,
    });

    const decided = buildDisputeDecidedNotifications({
      ...orderContext,
      decisionSummary: "dana dikembalikan ke Peminta",
    });
    expect(decided).toHaveLength(2);
    expect(decided.map((item) => item.dedupKey)).toEqual([
      `order:${orderContext.orderId}:dispute_decided:requester`,
      `order:${orderContext.orderId}:dispute_decided:supplier`,
    ]);

    const reversed = buildPayoutReversedNotification(orderContext);
    expect(reversed).toMatchObject({
      recipientUserId: orderContext.supplierUserId,
      category: "order_payout_reversed",
      dedupKey: `order:${orderContext.orderId}:payout_reversed:supplier`,
    });
  });

  it("normalizes notification payloads with explicit null dedupKey", () => {
    const normalized = normalizeNotificationCreateData({
      recipientUserId: "user-1",
      category: "custom",
      entityType: "order",
      entityId: orderContext.orderId,
      title: "t".repeat(200),
      body: "b".repeat(600),
    });

    expect(normalized.dedupKey).toBeNull();
    expect(normalized.title).toHaveLength(NOTIFICATION_TITLE_MAX_LENGTH);
    expect(normalized.body).toHaveLength(NOTIFICATION_BODY_MAX_LENGTH);
  });
});

describe("notification-service list mapping and target paths", () => {
  it("maps persisted notification fields to the API contract item", () => {
    const createdAt = new Date("2026-12-17T08:00:00.000Z");
    const item = toNotificationListItem(
      {
        id: "notification-1",
        category: "order_paid",
        title: "Pesanan Telah Dibayar",
        body: "Pesanan telah dibayar.",
        isRead: false,
        createdAt,
        aggregatedCount: 4,
      },
      "pemasok",
    );

    expect(item).toEqual({
      id: "notification-1",
      type: "order_paid",
      title: "Pesanan Telah Dibayar",
      message: "Pesanan telah dibayar.",
      targetPath: "/supplier/orders",
      isRead: false,
      createdAt: "2026-12-17T08:00:00.000Z",
      aggregatedCount: 4,
    });
    expect(Object.keys(item).sort()).toEqual([
      "aggregatedCount",
      "createdAt",
      "id",
      "isRead",
      "message",
      "targetPath",
      "title",
      "type",
    ]);
  });

  it("builds Free Request lifecycle and incoming notification content", () => {
    expect(
      buildFreeRequestStatusNotification({
        freeRequestId: "request-1",
        listingTitleSnapshot: "Kain Katun",
        status: "approved",
      }),
    ).toMatchObject({
      category: "free_request_approved",
      title: "Permintaan Disetujui",
      dedupKey: "free_request:request-1:approved",
    });
    expect(buildFreeRequestIncomingNotification("Kain Katun")).toMatchObject({
      category: "free_request_incoming",
      title: "Permintaan Baru",
      body: 'Ada permintaan baru untuk barang "Kain Katun".',
    });
  });

  it("returns safe internal target paths by category and recipient role", () => {
    expect(getSafeNotificationTargetPath("order_paid", "pemasok")).toBe(
      "/supplier/orders",
    );
    expect(getSafeNotificationTargetPath("order_paid", "peminta")).toBe(
      "/orders",
    );
    expect(
      getSafeNotificationTargetPath("order_pending_payment", "pemasok"),
    ).toBe("/supplier/orders");
    expect(getSafeNotificationTargetPath("dispute_decided", "peminta")).toBe(
      "/orders",
    );
    expect(getSafeNotificationTargetPath("dispute_decided", "admin")).toBe(
      "/admin/disputes",
    );
    expect(
      getSafeNotificationTargetPath("free_request_incoming", "pemasok"),
    ).toBe("/supplier/listings");
    expect(getSafeNotificationTargetPath("free_request_approved")).toBe(
      "/free-requests",
    );
    expect(
      getSafeNotificationTargetPath("https://evil.example/phishing", "peminta"),
    ).toBe("/");
  });
});
