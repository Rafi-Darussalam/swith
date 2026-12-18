import { describe, expect, it, vi } from "vitest";

import { DomainError } from "@/lib/errors";

import {
  buildDisputeIdempotencyKey,
  createDisputeService,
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
  settlementStatus: null,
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
  settlementType: null,
  settlementProviderReferenceId: null,
  settlementSettledAt: null,
  settlementRetryCount: 0,
  settlementLastErrorCode: null,
};

const createStubDeps = (
  overrides: Partial<DisputeServiceDependencies> = {},
): DisputeServiceDependencies => ({
  listDisputes: vi.fn(async () => await Promise.resolve([SAMPLE_LIST_ITEM])),
  findDisputeDetail: vi.fn(async () => await Promise.resolve(SAMPLE_DETAIL)),
  recordDecisionAndCreateSettlement: vi.fn<
    DisputeServiceDependencies["recordDecisionAndCreateSettlement"]
  >(async ({ disputeId, decision, decidedAt }) => {
    const settlementType =
      decision === "release_to_supplier" ? "payout" : "refund";

    return await Promise.resolve({
      disputeId,
      orderId: ORDER_ID,
      orderCode: "SW-20261218-AB12",
      settlementId: SETTLEMENT_ID,
      settlementType,
      amount: 150000,
      idempotencyKey: buildDisputeIdempotencyKey(ORDER_ID, settlementType),
      decidedAt,
    });
  }),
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
      });
    },
  ),
  gateway: {
    executePayout: vi.fn(
      async () =>
        await Promise.resolve({
          status: "succeeded" as const,
          providerReferenceId: "sbx-payout-123",
        }),
    ),
    executeRefund: vi.fn(
      async () =>
        await Promise.resolve({
          status: "succeeded" as const,
          providerReferenceId: "sbx-refund-123",
        }),
    ),
  },
  logSecurityEvent: vi.fn(),
  now: () => FIXED_DATE,
  ...overrides,
});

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
        executePayout: vi.fn(
          async () =>
            await Promise.resolve({
              status: "processing" as const,
              providerReferenceId: "sbx-payout-pending",
            }),
        ),
        executeRefund: vi.fn(),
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

  it("records failed settlement and keeps order disputed when gateway fails or throws", async () => {
    const deps = createStubDeps({
      gateway: {
        executePayout: vi.fn(async () => {
          await Promise.resolve();
          throw new Error("provider timeout");
        }),
        executeRefund: vi.fn(),
      },
    });
    const service = createDisputeService(deps);

    const result = await service.decideOrderDispute(
      { userId: "admin-1", role: "admin" },
      { disputeId: DISPUTE_ID, decision: "release_to_supplier" },
    );

    expect(result.orderStatus).toBe("disputed");
    expect(result.settlementStatus).toBe("failed");
    expect(deps.finalizeSettlement).toHaveBeenCalledWith(
      expect.objectContaining({
        outcome: expect.objectContaining({
          status: "failed",
          errorCode: "GATEWAY_UNAVAILABLE",
        }),
      }),
    );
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
});
