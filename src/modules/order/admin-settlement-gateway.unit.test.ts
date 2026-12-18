import { describe, expect, it, vi } from "vitest";

import {
  createIPaymuSandboxAdapter,
  createSimulationPaymentGatewayAdapter,
  resolvePaymentGatewayAdapter,
} from "./admin-settlement-gateway";

const SAMPLE_INPUT = {
  orderId: "0193d801-3344-7a00-8899-aabbccddeeff",
  orderCode: "SW-20261218-AB12",
  amount: 150000,
  idempotencyKey: "dispute:0193d801-3344-7a00-8899-aabbccddeeff:payout",
};

describe("paymentGatewayAdapter (ADR-004)", () => {
  it("resolves explicit simulation adapter and marks executionMode as simulation", async () => {
    const adapter = resolvePaymentGatewayAdapter({
      NODE_ENV: "development",
      PAYMENT_ADAPTER: "sandbox_simulation",
    });

    expect(adapter.executionMode).toBe("simulation");

    const outcome = await adapter.executePayout(SAMPLE_INPUT);

    expect(outcome.status).toBe("succeeded");
    expect(outcome.executionMode).toBe("simulation");
    expect(outcome.providerReferenceId).toMatch(/^sim-payout-/u);
  });

  it("forbids PAYMENT_ADAPTER=mock in production", () => {
    expect(() =>
      resolvePaymentGatewayAdapter({
        NODE_ENV: "production",
        PAYMENT_ADAPTER: "mock",
      }),
    ).toThrow(/forbidden in production/u);
  });

  it("refuses silent mock fallback when PAYMENT_ADAPTER=sandbox lacks credentials", () => {
    expect(() =>
      resolvePaymentGatewayAdapter({
        NODE_ENV: "production",
        PAYMENT_ADAPTER: "sandbox",
      }),
    ).toThrow(/PAYMENT_PROVIDER_BASE_URL/u);
  });

  it("maps iPaymu sandbox HTTP responses for succeeded, processing, failed, and timeout", async () => {
    const mockFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            Status: 200,
            Data: { TransactionId: "IPM-1001", Status: "berhasil" },
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            Status: 200,
            Data: { TransactionId: "IPM-1002", Status: "pending" },
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            Status: 400,
            code: "INVALID_ACCOUNT",
          }),
          { status: 400 },
        ),
      )
      .mockRejectedValueOnce(
        Object.assign(new Error("Request timed out"), { name: "TimeoutError" }),
      );

    const adapter = createIPaymuSandboxAdapter({
      baseUrl: "https://sandbox.ipaymu.com",
      va: "1179000899",
      apiKey: "sandbox-key-only",
      fetchImpl: mockFetch,
    });

    const succeeded = await adapter.executePayout(SAMPLE_INPUT);

    expect(succeeded).toEqual({
      status: "succeeded",
      providerReferenceId: "IPM-1001",
      executionMode: "provider",
    });

    const processing = await adapter.executeRefund(SAMPLE_INPUT);

    expect(processing.status).toBe("processing");
    expect(processing.providerReferenceId).toBe("IPM-1002");

    const failed = await adapter.executePayout(SAMPLE_INPUT);

    expect(failed.status).toBe("failed");
    expect(failed.errorCode).toBe("INVALID_ACCOUNT");

    const timedOut = await adapter.checkSettlementStatus({
      orderId: SAMPLE_INPUT.orderId,
      orderCode: SAMPLE_INPUT.orderCode,
      settlementType: "payout",
      idempotencyKey: SAMPLE_INPUT.idempotencyKey,
      providerReferenceId: "IPM-1002",
    });

    expect(timedOut).toEqual({
      status: "processing",
      providerReferenceId: "IPM-1002",
      executionMode: "provider",
      errorCode: "GATEWAY_TIMEOUT",
    });
  });

  it("supports configurable failure status on simulation adapter", async () => {
    const adapter = createSimulationPaymentGatewayAdapter({
      defaultStatus: "failed",
    });

    const outcome = await adapter.executeRefund(SAMPLE_INPUT);

    expect(outcome.status).toBe("failed");
    expect(outcome.executionMode).toBe("simulation");
    expect(outcome.errorCode).toBe("SIMULATION_FAILED");
  });
});
