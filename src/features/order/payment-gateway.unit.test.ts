import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";

import {
  createSandboxPaymentSession,
  verifyPaymentWebhookSignature,
} from "./payment-gateway";

describe("createSandboxPaymentSession", () => {
  it("builds sandbox checkoutUrl with providerReferenceId", () => {
    const session = createSandboxPaymentSession({
      orderId: "0193d8c1-44aa-7120-8c33-9f8e7d6c5b4a",
      orderCode: "SW-20261215-ABCD",
      amount: 150_000,
      idempotencyKey: "pay:0193d8c1-44aa-7120-8c33-9f8e7d6c5b4a",
    });

    expect(session.provider).toBe("sandbox");
    expect(session.providerReferenceId).toBe("sbx_SW-20261215-ABCD_0193d8c1");
    expect(session.checkoutUrl).toContain(
      "/orders/0193d8c1-44aa-7120-8c33-9f8e7d6c5b4a/sandbox-checkout",
    );
  });
});

describe("verifyPaymentWebhookSignature", () => {
  const originalSecret = process.env.PAYMENT_WEBHOOK_SECRET;

  afterEach(() => {
    process.env.PAYMENT_WEBHOOK_SECRET = originalSecret;
  });

  it("fails closed when PAYMENT_WEBHOOK_SECRET is not set", () => {
    delete process.env.PAYMENT_WEBHOOK_SECRET;

    expect(
      verifyPaymentWebhookSignature({
        rawBody: '{"eventId":"evt_1"}',
        signature: "abc",
      }),
    ).toBe(false);
  });

  it("returns true for valid HMAC-SHA256 signature and false for tampered body", () => {
    process.env.PAYMENT_WEBHOOK_SECRET = "test-webhook-secret";
    const rawBody = '{"eventId":"evt_1","amount":150000}';
    const validSignature = createHmac("sha256", "test-webhook-secret")
      .update(rawBody, "utf8")
      .digest("hex");

    expect(
      verifyPaymentWebhookSignature({
        rawBody,
        signature: validSignature,
      }),
    ).toBe(true);

    expect(
      verifyPaymentWebhookSignature({
        rawBody: '{"eventId":"evt_1","amount":1}',
        signature: validSignature,
      }),
    ).toBe(false);
  });
});
