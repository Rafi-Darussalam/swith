import { afterEach, describe, expect, it, vi } from "vitest";

import {
  resolvePaymentAdapterName,
  resolveXenditConfig,
  validatePaymentConfig,
} from "./payment-config";
import {
  createPaymentGatewayAdapter,
  createSandboxPaymentGatewayAdapter,
  createXenditPaymentGatewayAdapter,
  parsePaymentWebhookPayload,
  parsePayoutWebhookPayload,
  parseRefundWebhookPayload,
  verifyPaymentCallbackToken,
  verifyPayoutCallbackToken,
  verifyRefundCallbackToken,
  verifyXenditCallbackToken,
} from "./payment-gateway";

describe("payment-gateway", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  describe("configuration and factory", () => {
    it("selects sandbox by default or when explicitly configured", () => {
      vi.stubEnv("PAYMENT_ADAPTER", undefined);
      expect(resolvePaymentAdapterName()).toBe("sandbox");
      expect(createPaymentGatewayAdapter().provider).toBe("sandbox");

      vi.stubEnv("PAYMENT_ADAPTER", "sandbox");
      expect(createPaymentGatewayAdapter().provider).toBe("sandbox");
    });

    it("selects xendit adapter when PAYMENT_ADAPTER=xendit and secret key is valid", () => {
      vi.stubEnv("PAYMENT_ADAPTER", "xendit");
      vi.stubEnv("XENDIT_SECRET_KEY", "xnd_development_test_secret_123");
      vi.stubEnv("XENDIT_WEBHOOK_TOKEN_PAYMENT", "pay_tok_123");

      const adapter = createPaymentGatewayAdapter();

      expect(adapter.provider).toBe("xendit");
      expect(validatePaymentConfig().adapterName).toBe("xendit");
    });

    it("throws explicit configuration errors for unknown provider or missing/invalid Xendit keys", () => {
      vi.stubEnv("PAYMENT_ADAPTER", "ipaymu");
      expect(() => createPaymentGatewayAdapter()).toThrow(
        /Invalid PAYMENT_ADAPTER/u,
      );

      vi.stubEnv("PAYMENT_ADAPTER", "xendit");
      vi.stubEnv("XENDIT_SECRET_KEY", "");
      expect(() => createPaymentGatewayAdapter()).toThrow(
        /XENDIT_SECRET_KEY is required/u,
      );

      vi.stubEnv("XENDIT_SECRET_KEY", "invalid_prefix_key");
      expect(() => createPaymentGatewayAdapter()).toThrow(
        /must start with xnd_development_ or xnd_production_/u,
      );

      vi.stubEnv("XENDIT_SECRET_KEY", "xnd_development_test_secret_123");
      vi.stubEnv("APP_ENVIRONMENT", "production");
      expect(() => resolveXenditConfig()).toThrow(
        /development test key cannot be used when APP_ENVIRONMENT=production/u,
      );
    });
  });

  describe("callback token verification", () => {
    it("verifies x-callback-token in constant time and fails closed", () => {
      expect(
        verifyXenditCallbackToken({
          token: "tok_secret_123",
          expectedToken: "tok_secret_123",
        }),
      ).toBe(true);

      expect(
        verifyXenditCallbackToken({
          token: "wrong_token",
          expectedToken: "tok_secret_123",
        }),
      ).toBe(false);

      expect(
        verifyXenditCallbackToken({
          token: null,
          expectedToken: "tok_secret_123",
        }),
      ).toBe(false);

      expect(
        verifyXenditCallbackToken({
          token: "",
          expectedToken: "tok_secret_123",
        }),
      ).toBe(false);

      expect(
        verifyXenditCallbackToken({
          token: "tok_secret_123",
          expectedToken: "",
        }),
      ).toBe(false);

      vi.stubEnv("XENDIT_WEBHOOK_TOKEN_PAYMENT", "pay-tok");
      vi.stubEnv("XENDIT_WEBHOOK_TOKEN_REFUND", "rfd-tok");
      vi.stubEnv("XENDIT_WEBHOOK_TOKEN_PAYOUT", "po-tok");

      expect(verifyPaymentCallbackToken("pay-tok")).toBe(true);
      expect(verifyPaymentCallbackToken("rfd-tok")).toBe(false);
      expect(verifyRefundCallbackToken("rfd-tok")).toBe(true);
      expect(verifyPayoutCallbackToken("po-tok")).toBe(true);
    });
  });

  describe("webhook payload parsers", () => {
    it("parses sandbox webhook payload when provider is sandbox", () => {
      const parsed = parsePaymentWebhookPayload(
        {
          eventId: "evt_sandbox_1",
          eventType: "payment.succeeded",
          orderId: "550e8400-e29b-41d4-a716-446655440000",
          providerReferenceId: "sbx_ps_SW-20261216-ABCD_12345678",
          amount: 150000,
        },
        "sandbox",
      );

      expect(parsed).toEqual({
        provider: "sandbox",
        providerEventId: "evt_sandbox_1",
        eventType: "payment.succeeded",
        orderId: "550e8400-e29b-41d4-a716-446655440000",
        providerReferenceId: "sbx_ps_SW-20261216-ABCD_12345678",
        currency: "IDR",
        amount: 150000,
      });

      expect(
        parsePaymentWebhookPayload(
          {
            eventId: "evt_sandbox_1",
            eventType: "payment.succeeded",
            orderId: "550e8400-e29b-41d4-a716-446655440000",
            providerReferenceId: "sbx_ps_SW-20261216-ABCD_12345678",
            amount: 150000,
          },
          "xendit",
        ),
      ).toBeNull();
    });

    it("parses Xendit payment_session.completed, payment_session.expired, and payment.* payloads", () => {
      const completed = parsePaymentWebhookPayload(
        {
          event: "payment_session.completed",
          data: {
            payment_session_id: "ps-123",
            payment_request_id: "pr-123",
            payment_id: "py-123",
            reference_id: "SW-20261216-ABCD-ATT-1",
            status: "COMPLETED",
            currency: "IDR",
            amount: 150000,
          },
        },
        "xendit",
      );

      expect(completed).toEqual({
        provider: "xendit",
        providerEventId: "xendit:payment_session.completed:ps-123",
        eventType: "payment.succeeded",
        referenceId: "SW-20261216-ABCD-ATT-1",
        paymentSessionId: "ps-123",
        paymentRequestId: "pr-123",
        paymentId: "py-123",
        providerReferenceId: "ps-123",
        currency: "IDR",
        amount: 150000,
      });

      const expired = parsePaymentWebhookPayload(
        {
          event: "payment_session.expired",
          data: {
            payment_session_id: "ps-123",
            reference_id: "SW-20261216-ABCD-ATT-1",
            status: "EXPIRED",
            currency: "IDR",
            amount: 150000,
          },
        },
        "xendit",
      );

      expect(expired?.eventType).toBe("payment.expired");

      const failed = parsePaymentWebhookPayload(
        {
          event: "payment.failed",
          data: {
            id: "py-456",
            payment_request_id: "pr-456",
            reference_id: "SW-20261216-ABCD-ATT-1",
            status: "FAILED",
            currency: "IDR",
            amount: 150000,
          },
        },
        "xendit",
      );

      expect(failed?.eventType).toBe("payment.failed");
    });

    it("rejects legacy iPaymu payloads and malformed payloads", () => {
      expect(
        parsePaymentWebhookPayload({
          trx_id: "123456",
          sid: "sid-ipaymu-01",
          reference_id: "SW-20261216-ABCD",
          status: "berhasil",
          status_code: 1,
          amount: 150000,
        }),
      ).toBeNull();

      expect(parsePaymentWebhookPayload({ foo: "bar" })).toBeNull();
    });

    it("parses Xendit refund and payout V3 webhooks", () => {
      const refund = parseRefundWebhookPayload({
        event: "refund.succeeded",
        data: {
          refund_id: "rfd-123",
          reference_id: "rfd-order-1",
          payment_id: "py-123",
          status: "SUCCEEDED",
          amount: 50000,
          currency: "IDR",
        },
      });

      expect(refund).toEqual({
        provider: "xendit",
        providerEventId: "xendit:refund.succeeded:rfd-123",
        eventType: "refund.succeeded",
        refundId: "rfd-123",
        referenceId: "rfd-order-1",
        paymentId: "py-123",
        currency: "IDR",
        amount: 50000,
        failureCode: null,
      });

      const payoutReversed = parsePayoutWebhookPayload({
        event: "v3_payout.reversed",
        data: {
          payout_id: "po-123",
          reference_id: "po-order-1",
          status: "REVERSED",
          failure_code: "BANK_REJECTED",
          payout_details: {
            destination_amount: 50000,
            destination_currency: "IDR",
          },
        },
      });

      expect(payoutReversed).toEqual({
        provider: "xendit",
        providerEventId: "xendit:v3_payout.reversed:po-123",
        eventType: "v3_payout.reversed",
        payoutId: "po-123",
        referenceId: "po-order-1",
        currency: "IDR",
        amount: 50000,
        failureCode: "BANK_REJECTED",
      });
    });
  });

  describe("sandbox adapter", () => {
    it("creates deterministic checkout URL and verifies valid sandbox references", async () => {
      const adapter = createSandboxPaymentGatewayAdapter({
        baseUrl: "https://swith.example.com/",
      });

      const session = await adapter.createCheckoutSession({
        orderId: "550e8400-e29b-41d4-a716-446655440000",
        orderCode: "SW-20261216-ABCD",
        referenceId: "SW-20261216-ABCD-ATT-1",
        listingTitle: "Karton Bekas",
        amount: 50000,
        idempotencyKey: "pay:550e8400:1",
        successReturnUrl:
          "https://swith.example.com/orders/550e8400?payment=return",
        cancelReturnUrl:
          "https://swith.example.com/orders/550e8400?payment=cancelled",
      });

      expect(session.provider).toBe("sandbox");
      expect(session.paymentSessionId).toMatch(/^sbx_ps_SW-20261216-ABCD_/u);
      expect(session.checkoutUrl).toContain(
        "https://swith.example.com/orders/550e8400-e29b-41d4-a716-446655440000/sandbox-checkout",
      );

      const verified = await adapter.getPaymentStatus({
        provider: "sandbox",
        providerReferenceId: session.providerReferenceId,
        paymentSessionId: session.paymentSessionId,
        orderCode: "SW-20261216-ABCD",
        expectedAmount: 50000,
      });

      expect(verified.verified).toBe(true);
      expect(verified.status).toBe("paid");
    });
  });

  describe("Xendit adapter", () => {
    it("creates Payment Session via POST /sessions with Basic Auth and validates response", async () => {
      const fetchMock = vi.fn().mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            payment_session_id: "ps-abc-123",
            reference_id: "SW-20261216-ABCD-ATT-1",
            status: "ACTIVE",
            currency: "IDR",
            amount: 100000,
            mode: "PAYMENT_LINK",
            payment_link_url: "https://checkout.xendit.co/sessions/ps-abc-123",
          }),
          { status: 201 },
        ),
      );
      const secretKey = "xnd_development_secret_dont_leak";
      const adapter = createXenditPaymentGatewayAdapter({
        baseUrl: "https://api.xendit.co",
        secretKey,
        fetchImpl: fetchMock as unknown as typeof fetch,
      });

      const session = await adapter.createCheckoutSession({
        orderId: "550e8400-e29b-41d4-a716-446655440000",
        orderCode: "SW-20261216-ABCD",
        referenceId: "SW-20261216-ABCD-ATT-1",
        listingTitle: "Karton Bekas",
        amount: 100000,
        idempotencyKey: "pay:order-1:1",
        successReturnUrl: "https://swith.app/orders/1?payment=return",
        cancelReturnUrl: "https://swith.app/orders/1?payment=cancelled",
      });

      expect(session.provider).toBe("xendit");
      expect(session.paymentSessionId).toBe("ps-abc-123");
      expect(session.paymentLinkUrl).toBe(
        "https://checkout.xendit.co/sessions/ps-abc-123",
      );

      const [url, requestInit] = fetchMock.mock.calls[0] as [
        string,
        RequestInit,
      ];

      expect(url).toBe("https://api.xendit.co/sessions");
      expect(requestInit.method).toBe("POST");
      const authHeader = (requestInit.headers as Record<string, string>)
        .Authorization;

      expect(authHeader).toBe(
        `Basic ${Buffer.from(`${secretKey}:`, "utf8").toString("base64")}`,
      );
      const parsedBody = JSON.parse(String(requestInit.body)) as Record<
        string,
        unknown
      >;

      expect(parsedBody).toMatchObject({
        session_type: "PAY",
        mode: "PAYMENT_LINK",
        currency: "IDR",
        country: "ID",
        amount: 100000,
        reference_id: "SW-20261216-ABCD-ATT-1",
      });
    });

    it("handles checkout failure, timeout, invalid response without leaking secret key", async () => {
      const secretKey = "xnd_development_super_secret_xyz";
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              error_code: "API_VALIDATION_ERROR",
              message: "Invalid",
            }),
            { status: 400 },
          ),
        )
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ unexpected: true }), { status: 200 }),
        )
        .mockRejectedValueOnce(new DOMException("Timed out", "TimeoutError"));

      const adapter = createXenditPaymentGatewayAdapter({
        secretKey,
        fetchImpl: fetchMock as unknown as typeof fetch,
      });

      const input = {
        orderId: "550e8400-e29b-41d4-a716-446655440000",
        orderCode: "SW-1",
        referenceId: "SW-1-ATT-1",
        listingTitle: "Item",
        amount: 50000,
        idempotencyKey: "pay:1:1",
        successReturnUrl: "https://swith.app/s",
        cancelReturnUrl: "https://swith.app/c",
      };

      await expect(adapter.createCheckoutSession(input)).rejects.toThrow(
        /API_VALIDATION_ERROR/u,
      );
      await expect(adapter.createCheckoutSession(input)).rejects.toThrow(
        /invalid or incomplete response/u,
      );
      await expect(adapter.createCheckoutSession(input)).rejects.toThrow(
        /Timed out/u,
      );
    });

    it("verifies payment status via GET /v3/payment_requests/{id} and fails closed on mismatch or network error", async () => {
      const fetchMock = vi
        .fn()
        .mockRejectedValueOnce(new Error("network down"))
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              id: "pr-123",
              reference_id: "SW-1-ATT-1",
              status: "SUCCEEDED",
              currency: "IDR",
              request_amount: 99999,
              payment_id: "py-123",
            }),
            { status: 200 },
          ),
        )
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              id: "pr-123",
              reference_id: "SW-1-ATT-1",
              status: "SUCCEEDED",
              currency: "IDR",
              request_amount: 100000,
              payment_id: "py-123",
            }),
            { status: 200 },
          ),
        );

      const adapter = createXenditPaymentGatewayAdapter({
        secretKey: "xnd_development_test",
        fetchImpl: fetchMock as unknown as typeof fetch,
      });

      const unreachable = await adapter.getPaymentStatus({
        provider: "xendit",
        referenceId: "SW-1-ATT-1",
        paymentRequestId: "pr-123",
        providerReferenceId: "ps-123",
        orderCode: "SW-1",
        expectedAmount: 100000,
      });

      expect(unreachable).toEqual({
        verified: false,
        status: "unknown",
        errorCode: "PROVIDER_UNREACHABLE",
      });

      const mismatch = await adapter.getPaymentStatus({
        provider: "xendit",
        referenceId: "SW-1-ATT-1",
        paymentRequestId: "pr-123",
        providerReferenceId: "ps-123",
        orderCode: "SW-1",
        expectedAmount: 100000,
      });

      expect(mismatch).toEqual({
        verified: false,
        status: "unknown",
        errorCode: "AMOUNT_MISMATCH",
      });

      const ok = await adapter.getPaymentStatus({
        provider: "xendit",
        referenceId: "SW-1-ATT-1",
        paymentRequestId: "pr-123",
        providerReferenceId: "ps-123",
        orderCode: "SW-1",
        expectedAmount: 100000,
      });

      expect(ok).toMatchObject({
        verified: true,
        status: "paid",
        paymentId: "py-123",
        paymentRequestId: "pr-123",
      });
    });

    it("handles Xendit Refund V3 async PENDING, manual_review on unsupported channel, and real paymentId requirement", async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              id: "rfd-123",
              reference_id: "rfd-order-1",
              payment_id: "py-123",
              status: "PENDING",
              amount: 50000,
              currency: "IDR",
            }),
            { status: 201 },
          ),
        )
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              error_code: "CHANNEL_NOT_SUPPORTED",
            }),
            { status: 400 },
          ),
        );

      const adapter = createXenditPaymentGatewayAdapter({
        secretKey: "xnd_development_test",
        fetchImpl: fetchMock as unknown as typeof fetch,
      });

      const missingPaymentId = await adapter.createRefund({
        orderId: "order-1",
        orderCode: "SW-1",
        referenceId: "rfd-order-1",
        paymentId: "ps-123",
        paymentSessionId: "ps-123",
        amount: 50000,
        idempotencyKey: "refund:1",
      });

      expect(missingPaymentId.status).toBe("manual_review");

      const pendingRefund = await adapter.createRefund({
        orderId: "order-1",
        orderCode: "SW-1",
        referenceId: "rfd-order-1",
        paymentId: "py-123",
        paymentSessionId: "ps-123",
        amount: 50000,
        idempotencyKey: "refund:1",
      });

      expect(pendingRefund).toEqual({
        status: "processing",
        refundId: "rfd-123",
        providerReferenceId: "rfd-123",
        errorCode: undefined,
      });

      const unsupported = await adapter.createRefund({
        orderId: "order-1",
        orderCode: "SW-1",
        referenceId: "rfd-order-1",
        paymentId: "py-123",
        amount: 50000,
        idempotencyKey: "refund:1",
      });

      expect(unsupported.status).toBe("manual_review");
      expect(unsupported.errorCode).toBe("CHANNEL_NOT_SUPPORTED");
    });

    it("handles Xendit Payout V3 headers and async status transitions", async () => {
      const fetchMock = vi.fn().mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            id: "po-123",
            reference_id: "po-order-1",
            status: "PENDING_COMPLIANCE_ASSESSMENT",
          }),
          { status: 201 },
        ),
      );

      const adapter = createXenditPaymentGatewayAdapter({
        secretKey: "xnd_development_test",
        fetchImpl: fetchMock as unknown as typeof fetch,
      });

      const payout = await adapter.createPayout({
        orderId: "order-1",
        orderCode: "SW-1",
        referenceId: "po-order-1",
        amount: 50000,
        idempotencyKey: "payout:order-1",
        recipient: {
          accountHolderName: "CV Pemasok",
          channelCode: "ID_BCA",
          accountNumber: "1234567890",
          country: "ID",
          currency: "IDR",
        },
      });

      expect(payout).toEqual({
        status: "pending_compliance",
        payoutId: "po-123",
        providerReferenceId: "po-123",
        errorCode: undefined,
      });

      const [, requestInit] = fetchMock.mock.calls[0] as [string, RequestInit];

      expect(
        (requestInit.headers as Record<string, string>)["api-version"],
      ).toBe("2025-09-01");
      expect(
        (requestInit.headers as Record<string, string>)["idempotency-key"],
      ).toBe("payout:order-1");
    });
  });
});
