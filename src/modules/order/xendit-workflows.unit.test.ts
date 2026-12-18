import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { SettlementStatus } from "@/generated/prisma/enums";

const mockPrisma = {
  $transaction: vi.fn(),
  $queryRaw: vi.fn(),
  order: {
    findUnique: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn(),
  },
  paymentTransaction: {
    findFirst: vi.fn(),
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
  escrowSettlement: {
    findFirst: vi.fn(),
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn(),
    upsert: vi.fn(),
  },
  webhookEvent: {
    findUnique: vi.fn(),
    create: vi.fn(),
  },
  notification: {
    createMany: vi.fn(),
  },
};

vi.mock("@/lib/prisma", () => ({
  prisma: mockPrisma,
}));

import { POST as paymentWebhookPost } from "@/app/api/v1/webhooks/payment/route";
import { POST as payoutWebhookPost } from "@/app/api/v1/webhooks/payout/route";
import { POST as refundWebhookPost } from "@/app/api/v1/webhooks/refund/route";

import { initiateOrderPayment } from "./order-lifecycle-service";
import type { PaymentGatewayAdapter } from "./payment-gateway";
import { executePayoutWithGateway } from "./payout-service";
import { executeRefundWithGateway } from "./refund-service";
import { applySettlementOutcome } from "./settlement-service";
import {
  processPaymentWebhook,
  processPayoutWebhook,
  processRefundWebhook,
} from "./webhook-service";

type NotificationCreateCall = {
  data: Array<{
    recipientUserId: string;
    category: string;
    dedupKey: string | null;
    body: string;
  }>;
  skipDuplicates?: boolean;
};

const getNotificationCreateCalls = () =>
  mockPrisma.notification.createMany.mock.calls.map(
    (call) => call[0] as NotificationCreateCall,
  );

const buildMockXenditGateway = (
  overrides?: Partial<PaymentGatewayAdapter>,
): PaymentGatewayAdapter => ({
  provider: "xendit",
  createCheckoutSession: vi.fn().mockResolvedValue({
    provider: "xendit",
    referenceId: "SW-20261217-0001-ATT-1",
    paymentSessionId: "ps-xendit-1",
    paymentRequestId: "pr-xendit-1",
    paymentId: null,
    paymentLinkUrl: "https://checkout.xendit.co/sessions/ps-xendit-1",
    providerReferenceId: "ps-xendit-1",
    checkoutUrl: "https://checkout.xendit.co/sessions/ps-xendit-1",
  }),
  getPaymentStatus: vi.fn().mockResolvedValue({
    verified: true,
    status: "paid",
    referenceId: "SW-20261217-0001-ATT-1",
    paymentSessionId: "ps-xendit-1",
    paymentRequestId: "pr-xendit-1",
    paymentId: "py-xendit-1",
    amount: 150000,
    currency: "IDR",
  }),
  createRefund: vi.fn().mockResolvedValue({
    status: "processing",
    refundId: "rfd-xendit-1",
    providerReferenceId: "rfd-xendit-1",
  }),
  getRefundStatus: vi.fn().mockResolvedValue({
    status: "succeeded",
    refundId: "rfd-xendit-1",
    referenceId: "rfd-order-1",
    paymentId: "py-xendit-1",
    amount: 150000,
    currency: "IDR",
  }),
  createPayout: vi.fn().mockResolvedValue({
    status: "processing",
    payoutId: "po-xendit-1",
    providerReferenceId: "po-xendit-1",
  }),
  getPayoutStatus: vi.fn().mockResolvedValue({
    status: "succeeded",
    payoutId: "po-xendit-1",
    referenceId: "po-order-1",
  }),
  ...overrides,
});

describe("Xendit checkout, webhook, refund, and payout workflows", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.$transaction.mockImplementation(
      async (callback: (tx: typeof mockPrisma) => Promise<unknown>) =>
        await callback(mockPrisma),
    );
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  describe("Webhook route authentication", () => {
    it("rejects missing or invalid x-callback-token across payment, refund, and payout routes", async () => {
      vi.stubEnv("PAYMENT_ADAPTER", "xendit");
      vi.stubEnv("XENDIT_WEBHOOK_TOKEN_PAYMENT", "pay-secret");
      vi.stubEnv("XENDIT_WEBHOOK_TOKEN_REFUND", "refund-secret");
      vi.stubEnv("XENDIT_WEBHOOK_TOKEN_PAYOUT", "payout-secret");

      const routes = [
        paymentWebhookPost,
        refundWebhookPost,
        payoutWebhookPost,
      ] as const;

      for (const handler of routes) {
        const missingRes = await handler(
          new NextRequest("http://localhost/api/v1/webhooks/test", {
            method: "POST",
            body: "{}",
          }),
        );

        expect(missingRes.status).toBe(401);

        const wrongRes = await handler(
          new NextRequest("http://localhost/api/v1/webhooks/test", {
            method: "POST",
            headers: { "x-callback-token": "wrong-token" },
            body: "{}",
          }),
        );

        expect(wrongRes.status).toBe(401);
      }
    });

    it("rejects malformed JSON and invalid Xendit payloads even with valid token", async () => {
      vi.stubEnv("PAYMENT_ADAPTER", "xendit");
      vi.stubEnv("XENDIT_WEBHOOK_TOKEN_PAYMENT", "pay-secret");

      const badJsonRes = await paymentWebhookPost(
        new NextRequest("http://localhost/api/v1/webhooks/payment", {
          method: "POST",
          headers: { "x-callback-token": "pay-secret" },
          body: "{broken-json",
        }),
      );

      expect(badJsonRes.status).toBe(400);

      const legacyPayloadRes = await paymentWebhookPost(
        new NextRequest("http://localhost/api/v1/webhooks/payment", {
          method: "POST",
          headers: { "x-callback-token": "pay-secret" },
          body: JSON.stringify({
            trx_id: "123",
            sid: "sid-1",
            reference_id: "SW-1",
            status: "berhasil",
            status_code: 1,
            amount: 10000,
          }),
        }),
      );

      expect(legacyPayloadRes.status).toBe(400);
    });
  });

  describe("Checkout (initiateOrderPayment)", () => {
    const orderId = "550e8400-e29b-41d4-a716-446655440000";
    const requesterId = "req-user-1";

    it("creates payment attempt in DB before calling Xendit and saves session details", async () => {
      const gateway = buildMockXenditGateway();
      const callOrder: string[] = [];

      mockPrisma.order.findUnique.mockResolvedValue({
        id: orderId,
        orderCode: "SW-20261217-0001",
        listingId: "listing-1",
        supplierUserId: "sup-1",
        requesterUserId: requesterId,
        quantity: 2,
        listingTitleSnapshot: "Kain Perca",
        requesterNameSnapshot: "Budi",
        requesterWhatsappSnapshot: "628123456789",
        status: "pending_payment",
        totalAmount: BigInt(150000),
        paymentExpiresAt: new Date(Date.now() + 30 * 60 * 1000),
        requester: { email: "budi@example.com" },
        paymentTransactions: [],
      });

      mockPrisma.paymentTransaction.create.mockImplementation(async () => {
        callOrder.push("db.create");

        return { id: "ptx-1" };
      });

      (
        gateway.createCheckoutSession as ReturnType<typeof vi.fn>
      ).mockImplementationOnce(async () => {
        callOrder.push("xendit.createCheckoutSession");

        return {
          provider: "xendit",
          referenceId: "SW-20261217-0001-ATT-1",
          paymentSessionId: "ps-xendit-1",
          paymentRequestId: "pr-xendit-1",
          paymentId: null,
          paymentLinkUrl: "https://checkout.xendit.co/sessions/ps-xendit-1",
          providerReferenceId: "ps-xendit-1",
          checkoutUrl: "https://checkout.xendit.co/sessions/ps-xendit-1",
        };
      });

      mockPrisma.paymentTransaction.update.mockImplementation(async () => {
        callOrder.push("db.update");

        return {
          id: "ptx-1",
          providerReferenceId: "ps-xendit-1",
          checkoutUrl: "https://checkout.xendit.co/sessions/ps-xendit-1",
        };
      });

      const result = await initiateOrderPayment(
        { userId: requesterId, role: "peminta" },
        { orderId },
        { gateway },
      );

      expect(callOrder).toEqual([
        "db.create",
        "xendit.createCheckoutSession",
        "db.update",
      ]);
      expect(result.checkoutUrl).toBe(
        "https://checkout.xendit.co/sessions/ps-xendit-1",
      );
      expect(gateway.createCheckoutSession).toHaveBeenCalledWith(
        expect.objectContaining({
          amount: 150000,
          currency: "IDR",
          referenceId: "SW-20261217-0001-ATT-1",
        }),
      );
    });

    it("rejects non-owner, already-paid order, and in-flight duplicate checkout", async () => {
      const gateway = buildMockXenditGateway();

      mockPrisma.order.findUnique.mockResolvedValueOnce({
        id: orderId,
        orderCode: "SW-1",
        listingId: "listing-1",
        supplierUserId: "sup-1",
        requesterUserId: "other-user",
        quantity: 1,
        listingTitleSnapshot: "Barang",
        requesterNameSnapshot: "Lain",
        requesterWhatsappSnapshot: "628111111111",
        status: "pending_payment",
        totalAmount: BigInt(10000),
        paymentExpiresAt: new Date(Date.now() + 60_000),
        requester: { email: "other@example.com" },
        paymentTransactions: [],
      });

      await expect(
        initiateOrderPayment(
          { userId: requesterId, role: "peminta" },
          { orderId },
          { gateway },
        ),
      ).rejects.toMatchObject({ code: "NOT_FOUND", httpStatus: 404 });

      mockPrisma.order.findUnique.mockResolvedValueOnce({
        id: orderId,
        orderCode: "SW-1",
        listingId: "listing-1",
        supplierUserId: "sup-1",
        requesterUserId: requesterId,
        quantity: 1,
        listingTitleSnapshot: "Barang",
        requesterNameSnapshot: "Budi",
        requesterWhatsappSnapshot: "628111111111",
        status: "paid",
        totalAmount: BigInt(10000),
        paymentExpiresAt: new Date(Date.now() + 60_000),
        requester: { email: "budi@example.com" },
        paymentTransactions: [],
      });

      await expect(
        initiateOrderPayment(
          { userId: requesterId, role: "peminta" },
          { orderId },
          { gateway },
        ),
      ).rejects.toMatchObject({
        code: "INVALID_STATE_TRANSITION",
        httpStatus: 409,
      });

      mockPrisma.order.findUnique.mockResolvedValueOnce({
        id: orderId,
        orderCode: "SW-1",
        listingId: "listing-1",
        supplierUserId: "sup-1",
        requesterUserId: requesterId,
        quantity: 1,
        listingTitleSnapshot: "Barang",
        requesterNameSnapshot: "Budi",
        requesterWhatsappSnapshot: "628111111111",
        status: "pending_payment",
        totalAmount: BigInt(10000),
        paymentExpiresAt: new Date(Date.now() + 60_000),
        requester: { email: "budi@example.com" },
        paymentTransactions: [
          {
            id: "ptx-inflight",
            status: "initiated",
            providerReferenceId: null,
            paymentSessionId: null,
            checkoutUrl: null,
            paymentLinkUrl: null,
          },
        ],
      });

      await expect(
        initiateOrderPayment(
          { userId: requesterId, role: "peminta" },
          { orderId },
          { gateway },
        ),
      ).rejects.toMatchObject({
        code: "INVALID_STATE_TRANSITION",
        httpStatus: 409,
      });
      expect(gateway.createCheckoutSession).not.toHaveBeenCalled();
    });

    it("marks payment attempt failed when Xendit checkout session creation fails", async () => {
      const gateway = buildMockXenditGateway({
        createCheckoutSession: vi
          .fn()
          .mockRejectedValue(new Error("Xendit timeout")),
      });

      mockPrisma.order.findUnique.mockResolvedValueOnce({
        id: orderId,
        orderCode: "SW-1",
        listingId: "listing-1",
        supplierUserId: "sup-1",
        requesterUserId: requesterId,
        quantity: 1,
        listingTitleSnapshot: "Barang",
        requesterNameSnapshot: "Budi",
        requesterWhatsappSnapshot: "628111111111",
        status: "pending_payment",
        totalAmount: BigInt(50000),
        paymentExpiresAt: new Date(Date.now() + 60_000),
        requester: { email: "budi@example.com" },
        paymentTransactions: [],
      });
      mockPrisma.paymentTransaction.create.mockResolvedValueOnce({
        id: "ptx-fail-1",
      });

      await expect(
        initiateOrderPayment(
          { userId: requesterId, role: "peminta" },
          { orderId },
          { gateway },
        ),
      ).rejects.toMatchObject({ httpStatus: 502 });

      expect(mockPrisma.paymentTransaction.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "ptx-fail-1" },
          data: expect.objectContaining({ status: "failed" }),
        }),
      );
    });
  });

  describe("Payment Webhook verification (processPaymentWebhook)", () => {
    it("verifies via Xendit API, stores real paymentId, and rejects currency/amount mismatch", async () => {
      const gateway = buildMockXenditGateway();

      mockPrisma.webhookEvent.findUnique.mockResolvedValue(null);
      mockPrisma.paymentTransaction.findFirst.mockResolvedValue({
        id: "ptx-1",
        referenceId: "SW-20261217-0001-ATT-1",
        currency: "IDR",
        providerReferenceId: "ps-xendit-1",
        paymentSessionId: "ps-xendit-1",
        paymentRequestId: "pr-xendit-1",
        paymentId: null,
        order: {
          id: "order-1",
          orderCode: "SW-20261217-0001",
          totalAmount: BigInt(150000),
        },
      });

      await expect(
        processPaymentWebhook(
          {
            rawBody: "{}",
            payload: {
              provider: "xendit",
              providerEventId: "evt-curr",
              eventType: "payment.succeeded",
              referenceId: "SW-20261217-0001-ATT-1",
              paymentSessionId: "ps-xendit-1",
              providerReferenceId: "ps-xendit-1",
              currency: "USD",
              amount: 150000,
            },
          },
          { gateway },
        ),
      ).rejects.toMatchObject({ code: "VALIDATION_ERROR", httpStatus: 400 });

      await expect(
        processPaymentWebhook(
          {
            rawBody: "{}",
            payload: {
              provider: "xendit",
              providerEventId: "evt-amt",
              eventType: "payment.succeeded",
              referenceId: "SW-20261217-0001-ATT-1",
              paymentSessionId: "ps-xendit-1",
              providerReferenceId: "ps-xendit-1",
              currency: "IDR",
              amount: 1000,
            },
          },
          { gateway },
        ),
      ).rejects.toMatchObject({ code: "VALIDATION_ERROR", httpStatus: 400 });

      mockPrisma.order.findUnique.mockResolvedValueOnce({
        id: "order-1",
        orderCode: "SW-20261217-0001",
        listingId: "listing-1",
        supplierUserId: "sup-1",
        requesterUserId: "req-1",
        quantity: 2,
        listingTitleSnapshot: "Kain",
        totalAmount: BigInt(150000),
        status: "pending_payment",
        paymentExpiresAt: new Date(Date.now() + 60_000),
      });
      mockPrisma.paymentTransaction.findUnique.mockResolvedValueOnce({
        id: "ptx-1",
        orderId: "order-1",
      });

      const res = await processPaymentWebhook(
        {
          rawBody: "{}",
          payload: {
            provider: "xendit",
            providerEventId: "evt-ok",
            eventType: "payment.succeeded",
            referenceId: "SW-20261217-0001-ATT-1",
            paymentSessionId: "ps-xendit-1",
            paymentRequestId: "pr-xendit-1",
            paymentId: "py-xendit-1",
            providerReferenceId: "ps-xendit-1",
            currency: "IDR",
            amount: 150000,
          },
        },
        { gateway },
      );

      expect(res).toEqual({ ok: true, idempotent: false });
      expect(mockPrisma.paymentTransaction.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "ptx-1" },
          data: expect.objectContaining({
            status: "paid",
            paymentId: "py-xendit-1",
          }),
        }),
      );

      const paidCall = getNotificationCreateCalls().at(0);

      expect(paidCall?.skipDuplicates).toBe(true);
      expect(paidCall?.data.map((item) => item.dedupKey).sort()).toEqual([
        "order:order-1:paid:req-1",
        "order:order-1:paid:sup-1",
      ]);
      expect(
        paidCall?.data.every(
          (item) =>
            !item.body.includes("py-xendit-1") &&
            !item.body.includes("ps-xendit-1"),
        ),
      ).toBe(true);
    });
  });

  describe("Refund service and webhook", () => {
    it("requires real paymentId and keeps PENDING refund in processing instead of fake succeeded", async () => {
      const gateway = buildMockXenditGateway();

      const missingId = await executeRefundWithGateway(
        {
          orderId: "order-1",
          orderCode: "SW-1",
          amount: 50000,
          currency: "IDR",
          referenceId: "rfd-order-1",
          idempotencyKey: "refund:order-1",
          triggerSource: "admin_dispute_refund",
          paymentTransaction: {
            paymentId: null,
            paymentSessionId: "ps-1",
            paymentRequestId: "pr-1",
            providerReferenceId: "ps-1",
          },
        },
        gateway,
      );

      expect(missingId.status).toBe("manual_review");
      expect(gateway.createRefund).not.toHaveBeenCalled();

      const pendingResult = await executeRefundWithGateway(
        {
          orderId: "order-1",
          orderCode: "SW-1",
          amount: 50000,
          currency: "IDR",
          referenceId: "rfd-order-1",
          idempotencyKey: "refund:order-1",
          triggerSource: "admin_dispute_refund",
          paymentTransaction: {
            paymentId: "py-real-1",
            paymentSessionId: "ps-1",
            paymentRequestId: "pr-1",
            providerReferenceId: "ps-1",
          },
        },
        gateway,
      );

      expect(pendingResult.status).toBe("processing");
      expect(pendingResult.providerReferenceId).toBe("rfd-xendit-1");
    });

    it("processes refund.succeeded and refund.failed webhooks idempotently", async () => {
      const gateway = buildMockXenditGateway();

      mockPrisma.webhookEvent.findUnique.mockResolvedValueOnce(null);
      mockPrisma.escrowSettlement.findFirst.mockResolvedValueOnce({
        id: "stl-rfd-1",
        orderId: "order-1",
        settlementType: "refund",
        triggerSource: "admin_dispute_refund",
        amount: BigInt(150000),
        currency: "IDR",
        status: "processing",
        retryCount: 0,
        order: {
          id: "order-1",
          orderCode: "SW-1",
          status: "disputed",
          listingTitleSnapshot: "Kain",
          requesterUserId: "req-1",
          supplierUserId: "sup-1",
          dispute: { id: "disp-1" },
        },
      });

      const res = await processRefundWebhook(
        {
          rawBody: "{}",
          payload: {
            provider: "xendit",
            providerEventId: "evt-rfd-ok",
            eventType: "refund.succeeded",
            refundId: "rfd-xendit-1",
            referenceId: "rfd-order-1",
            paymentId: "py-xendit-1",
            currency: "IDR",
            amount: 150000,
          },
        },
        { gateway },
      );

      expect(res).toEqual({ ok: true, idempotent: false });
      expect(mockPrisma.escrowSettlement.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "stl-rfd-1" },
          data: expect.objectContaining({ status: "succeeded" }),
        }),
      );
      expect(mockPrisma.order.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "order-1", status: "disputed" },
          data: expect.objectContaining({ status: "refunded" }),
        }),
      );

      const refundCalls = getNotificationCreateCalls();

      expect(refundCalls.every((call) => call.skipDuplicates === true)).toBe(
        true,
      );
      expect(
        refundCalls
          .flatMap((call) => call.data)
          .map((item) => item.dedupKey)
          .sort(),
      ).toEqual([
        "order:order-1:refund_succeeded:requester",
        "order:order-1:refunded:req-1",
        "order:order-1:refunded:sup-1",
      ]);
    });
  });

  describe("Payout service and webhook", () => {
    it("blocks payout when feature flag is off or recipient account is missing/unverified", async () => {
      const gateway = buildMockXenditGateway();

      const disabled = await executePayoutWithGateway(
        {
          orderId: "order-1",
          orderCode: "SW-1",
          amount: 100000,
          currency: "IDR",
          referenceId: "po-order-1",
          idempotencyKey: "payout:order-1",
          supplierProfile: {
            verificationStatus: "verified",
            activeSubmission: {
              status: "approved",
              payoutChannel: "BCA",
              payoutAccountNumber: "1234567890",
              payoutAccountHolder: "CV Pemasok",
            },
          },
        },
        gateway,
        { payoutEnabled: false },
      );

      expect(disabled.status).toBe("pending");
      expect(disabled.errorCode).toBe("PAYOUT_FEATURE_DISABLED");
      expect(gateway.createPayout).not.toHaveBeenCalled();

      const missingBank = await executePayoutWithGateway(
        {
          orderId: "order-1",
          orderCode: "SW-1",
          amount: 100000,
          currency: "IDR",
          referenceId: "po-order-1",
          idempotencyKey: "payout:order-1",
          supplierProfile: {
            verificationStatus: "verified",
            activeSubmission: {
              status: "approved",
              payoutChannel: "",
              payoutAccountNumber: "",
              payoutAccountHolder: "",
            },
          },
        },
        gateway,
        { payoutEnabled: true },
      );

      expect(missingBank.status).toBe("manual_review");
      expect(missingBank.errorCode).toBe("SUPPLIER_PAYOUT_ACCOUNT_MISSING");
      expect(gateway.createPayout).not.toHaveBeenCalled();

      const valid = await executePayoutWithGateway(
        {
          orderId: "order-1",
          orderCode: "SW-1",
          amount: 100000,
          currency: "IDR",
          referenceId: "po-order-1",
          idempotencyKey: "payout:order-1",
          supplierProfile: {
            verificationStatus: "verified",
            activeSubmission: {
              status: "approved",
              payoutChannel: "BCA",
              payoutAccountNumber: "1234567890",
              payoutAccountHolder: "CV Pemasok",
            },
          },
        },
        gateway,
        { payoutEnabled: true },
      );

      expect(valid.status).toBe("processing");
      expect(gateway.createPayout).toHaveBeenCalledWith(
        expect.objectContaining({
          idempotencyKey: "payout:order-1",
          recipient: expect.objectContaining({
            channelCode: "ID_BCA",
            accountNumber: "1234567890",
            accountHolderName: "CV Pemasok",
          }),
        }),
      );
    });

    it("handles v3_payout.reversed by reverting completed order back to paid", async () => {
      const gateway = buildMockXenditGateway({
        getPayoutStatus: vi.fn().mockResolvedValue({
          status: "reversed",
          payoutId: "po-xendit-1",
          referenceId: "po-order-1",
          errorCode: "BANK_REVERSED",
        }),
      });

      mockPrisma.webhookEvent.findUnique.mockResolvedValueOnce(null);
      mockPrisma.escrowSettlement.findFirst.mockResolvedValueOnce({
        id: "stl-po-1",
        orderId: "order-1",
        settlementType: "payout",
        triggerSource: "manual_confirm",
        amount: BigInt(100000),
        currency: "IDR",
        status: "succeeded",
        retryCount: 0,
        order: {
          id: "order-1",
          orderCode: "SW-1",
          status: "completed",
          listingTitleSnapshot: "Kain",
          requesterUserId: "req-1",
          supplierUserId: "sup-1",
          dispute: null,
        },
      });

      const res = await processPayoutWebhook(
        {
          rawBody: "{}",
          payload: {
            provider: "xendit",
            providerEventId: "evt-po-rev",
            eventType: "v3_payout.reversed",
            payoutId: "po-xendit-1",
            referenceId: "po-order-1",
            currency: "IDR",
            amount: 100000,
            failureCode: "BANK_REVERSED",
          },
        },
        { gateway },
      );

      expect(res).toEqual({ ok: true, idempotent: false });
      expect(mockPrisma.escrowSettlement.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "stl-po-1" },
          data: expect.objectContaining({ status: "reversed" }),
        }),
      );
      expect(mockPrisma.order.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "order-1", status: "completed" },
          data: expect.objectContaining({ status: "paid", completedAt: null }),
        }),
      );

      const reversedCalls = getNotificationCreateCalls();

      expect(reversedCalls.every((call) => call.skipDuplicates === true)).toBe(
        true,
      );
      expect(
        reversedCalls
          .flatMap((call) => call.data)
          .map((item) => item.dedupKey)
          .sort(),
      ).toEqual([
        "order:order-1:paid:req-1",
        "order:order-1:paid:sup-1",
        "order:order-1:payout_reversed:supplier",
      ]);
    });
  });

  describe("Order notification trigger guards (US-408)", () => {
    const orderContext = {
      id: "order-1",
      orderCode: "SW-20261217-0001",
      listingTitleSnapshot: "Kain",
      requesterUserId: "req-1",
      supplierUserId: "sup-1",
    };
    const logEvent = vi.fn();

    it("does not notify when the order status transition did not persist", async () => {
      mockPrisma.escrowSettlement.update.mockResolvedValue({});
      mockPrisma.order.updateMany.mockResolvedValue({ count: 0 });

      await applySettlementOutcome({
        settlement: {
          id: "stl-1",
          orderId: "order-1",
          settlementType: "payout",
          triggerSource: "manual_confirm",
          retryCount: 0,
        },
        order: {
          ...orderContext,
          status: "paid",
          hasDispute: false,
        },
        outcomeStatus: "succeeded",
        providerReferenceId: "po-1",
        referenceId: "po-order-1",
        errorCode: null,
        now: new Date("2026-12-17T08:00:00.000Z"),
        logEvent,
        requestId: "req-1",
      });

      await applySettlementOutcome({
        settlement: {
          id: "stl-1",
          orderId: "order-1",
          settlementType: "payout",
          triggerSource: "manual_confirm",
          retryCount: 0,
        },
        order: {
          ...orderContext,
          status: "completed",
          hasDispute: false,
        },
        outcomeStatus: "reversed" as unknown as SettlementStatus,
        providerReferenceId: "po-1",
        referenceId: "po-order-1",
        errorCode: "BANK_REVERSED",
        now: new Date("2026-12-17T08:00:00.000Z"),
        logEvent,
        requestId: "req-1",
      });

      expect(mockPrisma.order.updateMany).toHaveBeenCalledTimes(2);
      expect(mockPrisma.notification.createMany).not.toHaveBeenCalled();
    });

    it("notifies only the requester when a late-payment refund succeeds", async () => {
      mockPrisma.escrowSettlement.update.mockResolvedValue({});

      await applySettlementOutcome({
        settlement: {
          id: "stl-late-1",
          orderId: "order-1",
          settlementType: "refund",
          triggerSource: "late_payment_refund",
          retryCount: 0,
        },
        order: {
          ...orderContext,
          status: "cancelled",
          hasDispute: false,
        },
        outcomeStatus: "succeeded",
        providerReferenceId: "rfd-1",
        referenceId: "rfd-order-1",
        errorCode: null,
        now: new Date("2026-12-17T08:00:00.000Z"),
        logEvent,
        requestId: "req-1",
      });

      expect(mockPrisma.order.updateMany).not.toHaveBeenCalled();
      const calls = getNotificationCreateCalls();

      expect(calls).toHaveLength(1);
      expect(calls[0]?.skipDuplicates).toBe(true);
      expect(calls[0]?.data).toEqual([
        expect.objectContaining({
          recipientUserId: "req-1",
          category: "order_refunded",
          dedupKey: "order:order-1:late_refund_succeeded:requester",
        }),
      ]);
    });
  });
});
