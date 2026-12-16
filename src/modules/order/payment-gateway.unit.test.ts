import { createHmac } from "node:crypto";

import { describe, expect, it, vi } from "vitest";

import {
  createIpaymuPaymentGatewayAdapter,
  createSandboxPaymentGatewayAdapter,
  parsePaymentWebhookPayload,
  verifyPaymentWebhookSignature,
} from "./payment-gateway";

describe("payment-gateway", () => {
  describe("verifyPaymentWebhookSignature", () => {
    it("accepts a valid HMAC-SHA256 signature", () => {
      const secret = "test-webhook-secret-123";
      const rawBody = JSON.stringify({ eventId: "evt_1", amount: 50000 });
      const signature = createHmac("sha256", secret)
        .update(rawBody, "utf8")
        .digest("hex");

      expect(
        verifyPaymentWebhookSignature({ rawBody, signature, secret }),
      ).toBe(true);
    });

    it("rejects invalid, missing, or empty signature and empty secret fail-closed", () => {
      const rawBody = '{"eventId":"evt_1"}';

      expect(
        verifyPaymentWebhookSignature({
          rawBody,
          signature: "deadbeef",
          secret: "secret",
        }),
      ).toBe(false);
      expect(
        verifyPaymentWebhookSignature({
          rawBody,
          signature: null,
          secret: "secret",
        }),
      ).toBe(false);
      expect(
        verifyPaymentWebhookSignature({
          rawBody,
          signature: "",
          secret: "secret",
        }),
      ).toBe(false);
      expect(
        verifyPaymentWebhookSignature({
          rawBody,
          signature: "deadbeef",
          secret: "",
        }),
      ).toBe(false);
    });
  });

  describe("parsePaymentWebhookPayload", () => {
    it("parses sandbox webhook payload", () => {
      const parsed = parsePaymentWebhookPayload({
        eventId: "evt_sandbox_1",
        eventType: "payment.succeeded",
        orderId: "550e8400-e29b-41d4-a716-446655440000",
        providerReferenceId: "sbx_SW-20261216-ABCD_12345678",
        amount: 150000,
      });

      expect(parsed).toEqual({
        provider: "sandbox",
        providerEventId: "evt_sandbox_1",
        eventType: "payment.succeeded",
        orderId: "550e8400-e29b-41d4-a716-446655440000",
        providerReferenceId: "sbx_SW-20261216-ABCD_12345678",
        amount: 150000,
      });
    });

    it("parses iPaymu notify payload for paid, failed, and expired statuses", () => {
      const paid = parsePaymentWebhookPayload({
        trx_id: "123456",
        sid: "sid-ipaymu-01",
        reference_id: "SW-20261216-ABCD",
        status: "berhasil",
        status_code: 1,
        amount: 150000,
      });

      expect(paid).toEqual({
        provider: "ipaymu",
        providerEventId: "ipaymu:123456:payment.succeeded",
        eventType: "payment.succeeded",
        orderCode: "SW-20261216-ABCD",
        providerReferenceId: "sid-ipaymu-01",
        amount: 150000,
      });

      const expired = parsePaymentWebhookPayload({
        trx_id: 987,
        sid: "sid-ipaymu-02",
        reference_id: "SW-20261216-ABCD",
        status: "expired",
        status_code: -2,
        amount: 150000,
      });

      expect(expired?.eventType).toBe("payment.expired");

      const failed = parsePaymentWebhookPayload({
        trx_id: "988",
        sid: "sid-ipaymu-03",
        reference_id: "SW-20261216-ABCD",
        status: "gagal",
        status_code: 2,
        amount: 150000,
      });

      expect(failed?.eventType).toBe("payment.failed");
    });

    it("rejects malformed payloads or extra unexpected keys in sandbox payload", () => {
      expect(
        parsePaymentWebhookPayload({
          eventId: "evt_1",
          eventType: "payment.succeeded",
          orderId: "550e8400-e29b-41d4-a716-446655440000",
          providerReferenceId: "sbx_1",
          amount: 1000,
          extraField: "injected",
        }),
      ).toBeNull();

      expect(parsePaymentWebhookPayload({ foo: "bar" })).toBeNull();
    });
  });

  describe("sandbox adapter", () => {
    it("creates deterministic checkout URL and verifies valid sandbox references", async () => {
      const adapter = createSandboxPaymentGatewayAdapter({
        baseUrl: "https://swith.example.com/",
      });

      const session = await adapter.createPaymentSession({
        orderId: "550e8400-e29b-41d4-a716-446655440000",
        orderCode: "SW-20261216-ABCD",
        listingTitle: "Karton Bekas",
        amount: 50000,
        idempotencyKey: "pay:550e8400:1",
        returnUrl: "https://swith.example.com/orders/550e8400",
        notifyUrl: "https://swith.example.com/api/v1/webhooks/payment",
      });

      expect(session.provider).toBe("sandbox");
      expect(session.providerReferenceId).toMatch(/^sbx_SW-20261216-ABCD_/u);
      expect(session.checkoutUrl).toContain(
        "https://swith.example.com/orders/550e8400-e29b-41d4-a716-446655440000/sandbox-checkout",
      );

      const verified = await adapter.verifyPaymentStatus({
        provider: "sandbox",
        providerReferenceId: session.providerReferenceId,
        orderCode: "SW-20261216-ABCD",
        expectedAmount: 50000,
      });

      expect(verified).toEqual({ verified: true, status: "paid" });

      const rejected = await adapter.verifyPaymentStatus({
        provider: "sandbox",
        providerReferenceId: "forged_ref",
        orderCode: "SW-20261216-ABCD",
        expectedAmount: 50000,
      });

      expect(rejected.verified).toBe(false);
    });
  });

  describe("iPaymu adapter", () => {
    it("fails closed when provider verification API is unreachable or returns non-paid", async () => {
      const fetchMock = vi.fn().mockRejectedValue(new Error("network down"));
      const adapter = createIpaymuPaymentGatewayAdapter({
        baseUrl: "https://sandbox.ipaymu.com",
        va: "1179000899",
        apiKey: "test-api-key",
        fetchImpl: fetchMock as unknown as typeof fetch,
      });

      const failed = await adapter.verifyPaymentStatus({
        provider: "ipaymu",
        providerReferenceId: "sid-123",
        orderCode: "SW-20261216-ABCD",
        expectedAmount: 100000,
      });

      expect(failed).toEqual({
        verified: false,
        status: "unknown",
        errorCode: "PROVIDER_UNREACHABLE",
      });

      fetchMock.mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            Status: 200,
            Data: { Status: 1, Amount: 100000 },
          }),
          { status: 200 },
        ),
      );

      const ok = await adapter.verifyPaymentStatus({
        provider: "ipaymu",
        providerReferenceId: "sid-123",
        orderCode: "SW-20261216-ABCD",
        expectedAmount: 100000,
      });

      expect(ok).toEqual({ verified: true, status: "paid" });
    });
  });
});
