import { describe, expect, it, vi } from "vitest";

import { DomainError } from "@/lib/errors";

import {
  SETTLEMENT_STALE_THRESHOLD_MS,
  buildDisputeIdempotencyKey,
  canRetryDisputeSettlement,
  createDisputeService,
  isSettlementNeedingAction,
} from "./dispute-service";
import type {
  DisputeServiceDependencies,
  OrderDisputeDetail,
  OrderDisputeListItem,
} from "./dispute-service";

const DISPUTE_ID = "0193d801-1122-7a00-8899-aabbccddeeff";
const ORDER_ID = "0193d801-3344-7a00-8899-aabbccddeeff";
const SETTLEMENT_ID = "0193d801-5566-7a00-8899-aabbccddeeff";
const FIXED_DATE = new Date("2026-12-18T06:00:00.000Z");

const SAMPLE_LIST_ITEM: OrderDisputeListItem = {
  disputeId: DISPUTE_ID,
  orderId: ORDER_ID,
  orderCode: "SW-20261218-AB12",
  requesterName: "UMKM Karsa",
  supplierName: "CV Sumber Jaya",
  totalAmount: 150000,
  reason: "Barang yang diterima tidak sesuai deskripsi.",
  reportedAt: "2026-12-17T08:00:00.000Z",
  decision: null,
  orderStatus: "disputed",
  settlementType: null,
  settlementStatus: null,
  settlementExecutionMode: null,
  settlementUpdatedAt: null,
  settlementNeedsAction: false,
};

const SAMPLE_DETAIL: OrderDisputeDetail = {
  ...SAMPLE_LIST_ITEM,
  listingTitle: "Kain Perca Katun",
  listingUnit: "kg",
  quantity: 10,
  unitPrice: 15000,
  decisionNote: null,
  decidedAt: null,
  decidedByAdminName: null,
  paymentStatus: "paid",
  paymentPaidAt: "2026-12-16T08:00:00.000Z",
  settlementProviderReferenceId: null,
  settlementSettledAt: null,
  settlementRetryCount: 0,
  settlementLastErrorCode: null,
  settlementCanRetry: false,
};

const createStubDeps = (
  overrides: Partial<DisputeServiceDependencies> = {},
): DisputeServiceDependencies => {
  let recordedSettlementType: "payout" | "refund" = "payout";

  return {
    listDisputes: vi.fn(async () => await Promise.resolve([SAMPLE_LIST_ITEM])),
    findDisputeDetail: vi.fn(async () => await Promise.resolve(SAMPLE_DETAIL)),
    recordDecisionAndCreateSettlement: vi.fn<
      DisputeServiceDependencies["recordDecisionAndCreateSettlement"]
    >(async ({ disputeId, decision, decidedAt }) => {
      recordedSettlementType =
        decision === "release_to_supplier" ? "payout" : "refund";

      return await Promise.resolve({
        disputeId,
        orderId: ORDER_ID,
        orderCode: "SW-20261218-AB12",
        settlementId: SETTLEMENT_ID,
        settlementType: recordedSettlementType,
        amount: 150000,
        idempotencyKey: buildDisputeIdempotencyKey(
          ORDER_ID,
          recordedSettlementType,
        ),
        decidedAt,
      });
    }),
    claimSettlementExecution: vi.fn<
      DisputeServiceDependencies["claimSettlementExecution"]
    >(
      async ({ disputeId, isRetry }) =>
        await Promise.resolve({
          disputeId,
          orderId: ORDER_ID,
          orderCode: "SW-20261218-AB12",
          settlementId: SETTLEMENT_ID,
          settlementType: recordedSettlementType,
          amount: 150000,
          idempotencyKey: buildDisputeIdempotencyKey(
            ORDER_ID,
            recordedSettlementType,
          ),
          providerReferenceId: null,
          mode: "dispatch" as const,
          retryCount: isRetry ? 1 : 0,
        }),
    ),
    finalizeSettlement: vi.fn<DisputeServiceDependencies["finalizeSettlement"]>(
      async ({ settlementType, outcome }) => {
        const orderStatus =
          outcome.status === "succeeded"
            ? settlementType === "payout"
              ? "completed"
              : "refunded"
            : "disputed";

        return await Promise.resolve({
          orderStatus,
          settlementStatus: outcome.status,
          executionMode: outcome.executionMode,
          retryCount: 0,
        });
      },
    ),
    gateway: {
      adapterName: "test-mock",
      executionMode: "simulation",
      executePayout: vi.fn(
        async () =>
          await Promise.resolve({
            status: "succeeded" as const,
            providerReferenceId: "sim-payout-123",
            executionMode: "simulation" as const,
          }),
      ),
      executeRefund: vi.fn(
        async () =>
          await Promise.resolve({
            status: "succeeded" as const,
            providerReferenceId: "sim-refund-123",
            executionMode: "simulation" as const,
          }),
      ),
      checkSettlementStatus: vi.fn(
        async () =>
          await Promise.resolve({
            status: "succeeded" as const,
            providerReferenceId: "sim-payout-123",
            executionMode: "simulation" as const,
          }),
      ),
    },
    logSecurityEvent: vi.fn(),
    now: () => FIXED_DATE,
    ...overrides,
  };
};

describe("disputeService", () => {
  it("lists disputes for an admin and denies non-admin actors with audit log", async () => {
    const deps = createStubDeps();
    const service = createDisputeService(deps);

    const items = await service.listOrderDisputes({
      userId: "admin-1",
      role: "admin",
    });

    expect(items).toHaveLength(1);

    await expect(
      service.listOrderDisputes({ userId: "req-1", role: "peminta" }, "rid-1"),
    ).rejects.toBeInstanceOf(DomainError);

    expect(deps.logSecurityEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        component: "dispute",
        actorId: "req-1",
        event: "dispute.queue.forbidden",
        outcome: "denied",
        requestId: "rid-1",
      }),
    );
  });

  it("throws NOT_FOUND when dispute detail does not exist", async () => {
    const deps = createStubDeps({
      findDisputeDetail: vi.fn(async () => await Promise.resolve(null)),
    });
    const service = createDisputeService(deps);

    await expect(
      service.getOrderDisputeDetail(
        { userId: "admin-1", role: "admin" },
        DISPUTE_ID,
      ),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("releases funds to supplier via payout with deterministic idempotency key", async () => {
    const deps = createStubDeps();
    const service = createDisputeService(deps);

    const result = await service.decideOrderDispute(
      { userId: "admin-1", role: "admin" },
      {
        disputeId: DISPUTE_ID,
        decision: "release_to_supplier",
        decisionNote: "  Bukti pengiriman lengkap  ",
      },
      "rid-2",
    );

    expect(result).toEqual({
      disputeId: DISPUTE_ID,
      orderId: ORDER_ID,
      decision: "release_to_supplier",
      orderStatus: "completed",
      settlementStatus: "succeeded",
      executionMode: "simulation",
      decidedAt: FIXED_DATE.toISOString(),
    });
    expect(deps.recordDecisionAndCreateSettlement).toHaveBeenCalledWith(
      expect.objectContaining({
        decisionNote: "Bukti pengiriman lengkap",
      }),
    );
    expect(deps.gateway.executePayout).toHaveBeenCalledWith(
      expect.objectContaining({
        idempotencyKey: `dispute:${ORDER_ID}:payout`,
      }),
    );
    expect(deps.gateway.executeRefund).not.toHaveBeenCalled();
  });

  it("refunds requester via refund gateway and transitions order to refunded", async () => {
    const deps = createStubDeps();
    const service = createDisputeService(deps);

    const result = await service.decideOrderDispute(
      { userId: "admin-1", role: "admin" },
      {
        disputeId: DISPUTE_ID,
        decision: "refund_to_requester",
      },
    );

    expect(result.orderStatus).toBe("refunded");
    expect(result.settlementStatus).toBe("succeeded");
    expect(deps.gateway.executeRefund).toHaveBeenCalledWith(
      expect.objectContaining({
        idempotencyKey: `dispute:${ORDER_ID}:refund`,
      }),
    );
  });

  it("keeps order in disputed status when settlement is still processing", async () => {
    const deps = createStubDeps({
      gateway: {
        adapterName: "ipaymu-sandbox",
        executionMode: "provider",
        executePayout: vi.fn(
          async () =>
            await Promise.resolve({
              status: "processing" as const,
              providerReferenceId: "sbx-payout-pending",
              executionMode: "provider" as const,
            }),
        ),
        executeRefund: vi.fn(),
        checkSettlementStatus: vi.fn(),
      },
    });
    const service = createDisputeService(deps);

    const result = await service.decideOrderDispute(
      { userId: "admin-1", role: "admin" },
      { disputeId: DISPUTE_ID, decision: "release_to_supplier" },
    );

    expect(result.orderStatus).toBe("disputed");
    expect(result.settlementStatus).toBe("processing");
  });

  it("keeps settlement in processing (not failed) on gateway timeout so it must be reconciled", async () => {
    const deps = createStubDeps({
      gateway: {
        adapterName: "ipaymu-sandbox",
        executionMode: "provider",
        executePayout: vi.fn(async () => {
          await Promise.resolve();
          throw new Error("provider timeout");
        }),
        executeRefund: vi.fn(),
        checkSettlementStatus: vi.fn(),
      },
    });
    const service = createDisputeService(deps);

    const result = await service.decideOrderDispute(
      { userId: "admin-1", role: "admin" },
      { disputeId: DISPUTE_ID, decision: "release_to_supplier" },
    );

    expect(result.orderStatus).toBe("disputed");
    expect(result.settlementStatus).toBe("processing");
    expect(deps.finalizeSettlement).toHaveBeenCalledWith(
      expect.objectContaining({
        outcome: expect.objectContaining({
          status: "processing",
          errorCode: "GATEWAY_TIMEOUT",
        }),
      }),
    );
  });

  it("keeps order disputed when provider explicitly returns failed", async () => {
    const deps = createStubDeps({
      gateway: {
        adapterName: "ipaymu-sandbox",
        executionMode: "provider",
        executePayout: vi.fn(
          async () =>
            await Promise.resolve({
              status: "failed" as const,
              providerReferenceId: "ref-fail-1",
              executionMode: "provider" as const,
              errorCode: "INSUFFICIENT_BALANCE",
            }),
        ),
        executeRefund: vi.fn(),
        checkSettlementStatus: vi.fn(),
      },
    });
    const service = createDisputeService(deps);

    const result = await service.decideOrderDispute(
      { userId: "admin-1", role: "admin" },
      { disputeId: DISPUTE_ID, decision: "release_to_supplier" },
    );

    expect(result.orderStatus).toBe("disputed");
    expect(result.settlementStatus).toBe("failed");
  });

  it("propagates ALREADY_DECIDED without invoking payment gateway", async () => {
    const deps = createStubDeps({
      recordDecisionAndCreateSettlement: vi.fn(async () => {
        await Promise.resolve();
        throw new DomainError({
          code: "ALREADY_DECIDED",
          httpStatus: 409,
          safeMessage: "Sengketa pesanan ini sudah diputuskan sebelumnya.",
        });
      }),
    });
    const service = createDisputeService(deps);

    await expect(
      service.decideOrderDispute(
        { userId: "admin-1", role: "admin" },
        { disputeId: DISPUTE_ID, decision: "release_to_supplier" },
      ),
    ).rejects.toMatchObject({ code: "ALREADY_DECIDED" });

    expect(deps.gateway.executePayout).not.toHaveBeenCalled();
    expect(deps.gateway.executeRefund).not.toHaveBeenCalled();
  });

  it("retries failed settlement using the exact same idempotency key and logs audit event", async () => {
    const deps = createStubDeps({
      claimSettlementExecution: vi.fn(
        async () =>
          await Promise.resolve({
            disputeId: DISPUTE_ID,
            orderId: ORDER_ID,
            orderCode: "SW-20261218-AB12",
            settlementId: SETTLEMENT_ID,
            settlementType: "refund" as const,
            amount: 150000,
            idempotencyKey: buildDisputeIdempotencyKey(ORDER_ID, "refund"),
            providerReferenceId: "ref-prev",
            mode: "dispatch" as const,
            retryCount: 1,
          }),
      ),
      finalizeSettlement: vi.fn(
        async () =>
          await Promise.resolve({
            orderStatus: "refunded" as const,
            settlementStatus: "succeeded" as const,
            executionMode: "simulation" as const,
            retryCount: 1,
          }),
      ),
    });
    const service = createDisputeService(deps);

    const result = await service.retryDisputeSettlement(
      { userId: "admin-1", role: "admin" },
      { disputeId: DISPUTE_ID },
      "rid-retry-1",
    );

    expect(result).toEqual({
      disputeId: DISPUTE_ID,
      orderId: ORDER_ID,
      settlementId: SETTLEMENT_ID,
      settlementType: "refund",
      orderStatus: "refunded",
      settlementStatus: "succeeded",
      executionMode: "simulation",
      mode: "dispatch",
      retryCount: 1,
    });
    expect(deps.gateway.executeRefund).toHaveBeenCalledWith(
      expect.objectContaining({
        idempotencyKey: `dispute:${ORDER_ID}:refund`,
      }),
    );
    expect(deps.gateway.executePayout).not.toHaveBeenCalled();
    expect(deps.logSecurityEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        component: "dispute",
        actorId: "admin-1",
        event: "dispute.settlement.retry",
        outcome: "success",
        requestId: "rid-retry-1",
      }),
    );
  });

  it("reconciles processing settlement via checkSettlementStatus without blind re-dispatch", async () => {
    const deps = createStubDeps({
      claimSettlementExecution: vi.fn(
        async () =>
          await Promise.resolve({
            disputeId: DISPUTE_ID,
            orderId: ORDER_ID,
            orderCode: "SW-20261218-AB12",
            settlementId: SETTLEMENT_ID,
            settlementType: "payout" as const,
            amount: 150000,
            idempotencyKey: buildDisputeIdempotencyKey(ORDER_ID, "payout"),
            providerReferenceId: "ref-proc-1",
            mode: "reconcile" as const,
            retryCount: 1,
          }),
      ),
    });
    const service = createDisputeService(deps);

    const result = await service.retryDisputeSettlement(
      { userId: "admin-1", role: "admin" },
      { disputeId: DISPUTE_ID },
    );

    expect(result.mode).toBe("reconcile");
    expect(result.settlementStatus).toBe("succeeded");
    expect(deps.gateway.checkSettlementStatus).toHaveBeenCalledWith(
      expect.objectContaining({
        idempotencyKey: `dispute:${ORDER_ID}:payout`,
        providerReferenceId: "ref-proc-1",
      }),
    );
    expect(deps.gateway.executePayout).not.toHaveBeenCalled();
    expect(deps.gateway.executeRefund).not.toHaveBeenCalled();
  });

  it("rejects non-admin retry attempts with FORBIDDEN and audit log", async () => {
    const deps = createStubDeps();
    const service = createDisputeService(deps);

    await expect(
      service.retryDisputeSettlement(
        { userId: "sup-1", role: "pemasok" },
        { disputeId: DISPUTE_ID },
        "rid-deny-retry",
      ),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    expect(deps.claimSettlementExecution).not.toHaveBeenCalled();
    expect(deps.logSecurityEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        event: "dispute.settlement.retry.forbidden",
        outcome: "denied",
      }),
    );
  });

  it("detects settlements needing action based on failed status and SLA threshold", () => {
    const now = new Date("2026-12-18T06:30:00.000Z");
    const freshDate = new Date(now.getTime() - 60_000);
    const staleDate = new Date(now.getTime() - SETTLEMENT_STALE_THRESHOLD_MS);

    expect(isSettlementNeedingAction("failed", freshDate, now)).toBe(true);
    expect(isSettlementNeedingAction("processing", freshDate, now)).toBe(false);
    expect(isSettlementNeedingAction("processing", staleDate, now)).toBe(true);
    expect(isSettlementNeedingAction("pending", staleDate, now)).toBe(true);
    expect(isSettlementNeedingAction("succeeded", staleDate, now)).toBe(false);
    expect(isSettlementNeedingAction(null, null, now)).toBe(false);

    expect(canRetryDisputeSettlement("release_to_supplier", "failed")).toBe(
      true,
    );
    expect(canRetryDisputeSettlement("release_to_supplier", "processing")).toBe(
      true,
    );
    expect(canRetryDisputeSettlement("release_to_supplier", "succeeded")).toBe(
      false,
    );
    expect(canRetryDisputeSettlement(null, "failed")).toBe(false);
  });
});
