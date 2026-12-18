import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import {
  disconnectTestPrisma,
  getTestPrisma,
} from "../../../../test/helpers/db";
import {
  SETTLEMENT_IN_FLIGHT_LOCK_MS,
  buildDisputeIdempotencyKey,
  createPrismaDisputeService,
} from "../dispute-service";
import type { DisputeActor } from "../dispute-service";
import type { PaymentGatewayAdapter } from "../admin-settlement-gateway";

const RUN_TAG = randomUUID().slice(0, 8);
const REGENCY_ID = `od-r-${RUN_TAG}`;
const DISTRICT_ID = `od-d-${RUN_TAG}`;
const SUPPLIER_USER_ID = `int-od-sup-${RUN_TAG}`;
const REQUESTER_USER_ID = `int-od-req-${RUN_TAG}`;
const ADMIN_A_ID = `int-od-adm-a-${RUN_TAG}`;
const ADMIN_B_ID = `int-od-adm-b-${RUN_TAG}`;

const ADMIN_A: DisputeActor = { userId: ADMIN_A_ID, role: "admin" };
const ADMIN_B: DisputeActor = { userId: ADMIN_B_ID, role: "admin" };

const createDisputedOrderFixture = async (suffix: string, stockQty = 5) => {
  const prisma = getTestPrisma();
  const listing = await prisma.listing.create({
    data: {
      supplierUserId: SUPPLIER_USER_ID,
      category: "bahan_sisa_produksi",
      listingType: "paid",
      title: `Kain Sisa ${suffix}`,
      description: "Bahan sisa produksi bersih",
      stockQuantity: stockQty,
      unit: "kg",
      pricePerUnit: BigInt(25000),
      regencyId: REGENCY_ID,
      districtId: DISTRICT_ID,
      status: "active",
    },
    select: { id: true },
  });

  const order = await prisma.order.create({
    data: {
      orderCode: `SW-INT-${RUN_TAG}-${suffix}`,
      listingId: listing.id,
      supplierUserId: SUPPLIER_USER_ID,
      requesterUserId: REQUESTER_USER_ID,
      quantity: 2,
      unitPriceSnapshot: BigInt(25000),
      totalAmount: BigInt(50000),
      listingTitleSnapshot: `Kain Sisa ${suffix}`,
      listingUnitSnapshot: "kg",
      requesterNameSnapshot: "UMKM Test",
      requesterTypeSnapshot: "umkm",
      requesterRegencyNameSnapshot: "Regency Test",
      requesterDistrictNameSnapshot: "District Test",
      requesterWhatsappSnapshot: "6281234567890",
      status: "disputed",
      paymentExpiresAt: new Date(Date.now() + 3600_000),
      paidAt: new Date(),
    },
    select: { id: true, orderCode: true },
  });

  const dispute = await prisma.orderDispute.create({
    data: {
      orderId: order.id,
      requesterUserId: REQUESTER_USER_ID,
      reason: `Masalah pesanan ${suffix}`,
    },
    select: { id: true },
  });

  return {
    listingId: listing.id,
    orderId: order.id,
    orderCode: order.orderCode,
    disputeId: dispute.id,
  };
};

describe("Dispute Settlement Lifecycle (PostgreSQL integration)", () => {
  beforeAll(async () => {
    const prisma = getTestPrisma();

    await prisma.regency.create({
      data: {
        id: REGENCY_ID,
        name: `Regency ${RUN_TAG}`,
        isActive: true,
        districts: {
          create: {
            id: DISTRICT_ID,
            name: `District ${RUN_TAG}`,
            isActive: true,
          },
        },
      },
    });

    await prisma.user.createMany({
      data: [
        {
          id: SUPPLIER_USER_ID,
          name: "Pemasok Dispute Int",
          email: `od-sup-${RUN_TAG}@example.test`,
          role: "pemasok",
        },
        {
          id: REQUESTER_USER_ID,
          name: "Peminta Dispute Int",
          email: `od-req-${RUN_TAG}@example.test`,
          role: "peminta",
        },
        {
          id: ADMIN_A_ID,
          name: "Admin A",
          email: `od-adma-${RUN_TAG}@example.test`,
          role: "admin",
        },
        {
          id: ADMIN_B_ID,
          name: "Admin B",
          email: `od-admb-${RUN_TAG}@example.test`,
          role: "admin",
        },
      ],
    });
  });

  afterAll(async () => {
    const prisma = getTestPrisma();

    await prisma.notification.deleteMany({
      where: {
        recipientUserId: {
          in: [SUPPLIER_USER_ID, REQUESTER_USER_ID, ADMIN_A_ID, ADMIN_B_ID],
        },
      },
    });
    await prisma.order.deleteMany({
      where: { supplierUserId: SUPPLIER_USER_ID },
    });
    await prisma.listing.deleteMany({
      where: { supplierUserId: SUPPLIER_USER_ID },
    });
    await prisma.user.deleteMany({
      where: {
        id: {
          in: [SUPPLIER_USER_ID, REQUESTER_USER_ID, ADMIN_A_ID, ADMIN_B_ID],
        },
      },
    });
    await prisma.district.deleteMany({ where: { id: DISTRICT_ID } });
    await prisma.regency.deleteMany({ where: { id: REGENCY_ID } });

    await disconnectTestPrisma();
  });

  it("enforces SELECT FOR UPDATE so concurrent decisions produce exactly one settlement and reject the second", async () => {
    const prisma = getTestPrisma();
    const fixture = await createDisputedOrderFixture("CONC1");

    const gateway: PaymentGatewayAdapter = {
      adapterName: "test-mock",
      executionMode: "simulation",
      executePayout: vi.fn(
        async () =>
          await Promise.resolve({
            status: "succeeded" as const,
            providerReferenceId: `sim-payout-${RUN_TAG}-1`,
            executionMode: "simulation" as const,
          }),
      ),
      executeRefund: vi.fn(
        async () =>
          await Promise.resolve({
            status: "succeeded" as const,
            providerReferenceId: `sim-refund-${RUN_TAG}-1`,
            executionMode: "simulation" as const,
          }),
      ),
      checkSettlementStatus: vi.fn(),
    };

    const service = createPrismaDisputeService({ gateway });

    const [first, second] = await Promise.allSettled([
      service.decideOrderDispute(ADMIN_A, {
        disputeId: fixture.disputeId,
        decision: "release_to_supplier",
        decisionNote: "Bukti sah",
      }),
      service.decideOrderDispute(ADMIN_B, {
        disputeId: fixture.disputeId,
        decision: "refund_to_requester",
      }),
    ]);

    const fulfilled = [first, second].filter((r) => r.status === "fulfilled");
    const rejected = [first, second].filter((r) => r.status === "rejected");

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0]?.reason).toMatchObject({ code: "ALREADY_DECIDED" });

    const settlements = await prisma.escrowSettlement.findMany({
      where: { orderId: fixture.orderId },
    });

    expect(settlements).toHaveLength(1);
    expect(settlements[0]?.status).toBe("succeeded");

    const updatedOrder = await prisma.order.findUniqueOrThrow({
      where: { id: fixture.orderId },
    });

    expect(["completed", "refunded"]).toContain(updatedOrder.status);
  });

  it("keeps order disputed on failed settlement, retries with same idempotency key without creating a new row, and never restores stock on refund", async () => {
    const prisma = getTestPrisma();
    const fixture = await createDisputedOrderFixture("RETRY1", 3);

    const executeRefund = vi
      .fn<PaymentGatewayAdapter["executeRefund"]>()
      .mockResolvedValueOnce({
        status: "failed",
        providerReferenceId: null,
        executionMode: "provider",
        errorCode: "PROVIDER_TEMP_FAIL",
      })
      .mockResolvedValueOnce({
        status: "succeeded",
        providerReferenceId: `prov-refund-${RUN_TAG}-1`,
        executionMode: "provider",
      });

    const gateway: PaymentGatewayAdapter = {
      adapterName: "ipaymu-sandbox",
      executionMode: "provider",
      executePayout: vi.fn(),
      executeRefund,
      checkSettlementStatus: vi.fn(),
    };

    const service = createPrismaDisputeService({ gateway });

    const initial = await service.decideOrderDispute(ADMIN_A, {
      disputeId: fixture.disputeId,
      decision: "refund_to_requester",
    });

    expect(initial.settlementStatus).toBe("failed");
    expect(initial.orderStatus).toBe("disputed");

    const orderAfterFail = await prisma.order.findUniqueOrThrow({
      where: { id: fixture.orderId },
    });

    expect(orderAfterFail.status).toBe("disputed");

    const retried = await service.retryDisputeSettlement(ADMIN_B, {
      disputeId: fixture.disputeId,
    });

    expect(retried.settlementStatus).toBe("succeeded");
    expect(retried.orderStatus).toBe("refunded");
    expect(retried.retryCount).toBe(1);

    const expectedKey = buildDisputeIdempotencyKey(fixture.orderId, "refund");

    expect(executeRefund).toHaveBeenCalledTimes(2);
    expect(executeRefund.mock.calls[0]?.[0].idempotencyKey).toBe(expectedKey);
    expect(executeRefund.mock.calls[1]?.[0].idempotencyKey).toBe(expectedKey);

    const settlements = await prisma.escrowSettlement.findMany({
      where: { orderId: fixture.orderId },
    });

    expect(settlements).toHaveLength(1);
    expect(settlements[0]?.status).toBe("succeeded");

    const listingAfterRefund = await prisma.listing.findUniqueOrThrow({
      where: { id: fixture.listingId },
    });

    expect(listingAfterRefund.stockQuantity).toBe(3);

    await expect(
      service.retryDisputeSettlement(ADMIN_A, {
        disputeId: fixture.disputeId,
      }),
    ).rejects.toMatchObject({ code: "INVALID_STATE_TRANSITION" });
  });

  it("handles gateway timeout as processing, blocks concurrent retry, and reconciles via checkSettlementStatus once stale", async () => {
    const prisma = getTestPrisma();
    const fixture = await createDisputedOrderFixture("TIME1");

    const executePayout = vi
      .fn<PaymentGatewayAdapter["executePayout"]>()
      .mockRejectedValueOnce(new Error("socket timeout"));

    const checkSettlementStatus = vi
      .fn<PaymentGatewayAdapter["checkSettlementStatus"]>()
      .mockResolvedValueOnce({
        status: "succeeded",
        providerReferenceId: `prov-reconciled-${RUN_TAG}-1`,
        executionMode: "provider",
      });

    const gateway: PaymentGatewayAdapter = {
      adapterName: "ipaymu-sandbox",
      executionMode: "provider",
      executePayout,
      executeRefund: vi.fn(
        async () =>
          await Promise.resolve({
            status: "succeeded" as const,
            providerReferenceId: `sim-refund-${RUN_TAG}-1`,
            executionMode: "simulation" as const,
          }),
      ),
      checkSettlementStatus,
    };

    const baseTime = new Date("2026-12-18T12:00:00.000Z");
    let currentTime = baseTime;

    const service = createPrismaDisputeService({
      gateway,
      now: () => currentTime,
    });

    const afterTimeout = await service.decideOrderDispute(ADMIN_A, {
      disputeId: fixture.disputeId,
      decision: "release_to_supplier",
    });

    expect(afterTimeout.settlementStatus).toBe("processing");
    expect(afterTimeout.orderStatus).toBe("disputed");

    await expect(
      service.retryDisputeSettlement(ADMIN_B, {
        disputeId: fixture.disputeId,
      }),
    ).rejects.toMatchObject({ code: "INVALID_STATE_TRANSITION" });

    currentTime = new Date(
      baseTime.getTime() + SETTLEMENT_IN_FLIGHT_LOCK_MS + 5_000,
    );

    const reconciled = await service.retryDisputeSettlement(ADMIN_B, {
      disputeId: fixture.disputeId,
    });

    expect(reconciled.mode).toBe("reconcile");
    expect(reconciled.settlementStatus).toBe("succeeded");
    expect(reconciled.orderStatus).toBe("completed");
    expect(executePayout).toHaveBeenCalledTimes(1);
    expect(checkSettlementStatus).toHaveBeenCalledTimes(1);
  });

  it("prevents concurrent double-dispatch when two admins retry a failed settlement simultaneously", async () => {
    const prisma = getTestPrisma();
    const fixture = await createDisputedOrderFixture("CONCRETRY");

    let resolveSlowPayout: (() => void) | undefined;
    const slowPayoutGate = new Promise<void>((resolve) => {
      resolveSlowPayout = resolve;
    });

    const executePayout = vi
      .fn<PaymentGatewayAdapter["executePayout"]>()
      .mockResolvedValueOnce({
        status: "failed",
        providerReferenceId: null,
        executionMode: "provider",
        errorCode: "INITIAL_FAIL",
      })
      .mockImplementationOnce(async () => {
        await slowPayoutGate;

        return {
          status: "succeeded",
          providerReferenceId: `prov-conc-retry-${RUN_TAG}`,
          executionMode: "provider",
        };
      });

    const gateway: PaymentGatewayAdapter = {
      adapterName: "ipaymu-sandbox",
      executionMode: "provider",
      executePayout,
      executeRefund: vi.fn(
        async () =>
          await Promise.resolve({
            status: "succeeded" as const,
            providerReferenceId: `sim-refund-${RUN_TAG}-1`,
            executionMode: "simulation" as const,
          }),
      ),
      checkSettlementStatus: vi.fn(),
    };

    const service = createPrismaDisputeService({ gateway });

    await service.decideOrderDispute(ADMIN_A, {
      disputeId: fixture.disputeId,
      decision: "release_to_supplier",
    });

    const retryA = service.retryDisputeSettlement(ADMIN_A, {
      disputeId: fixture.disputeId,
    });
    const retryB = service.retryDisputeSettlement(ADMIN_B, {
      disputeId: fixture.disputeId,
    });

    setTimeout(() => {
      resolveSlowPayout?.();
    }, 50);

    const [resultA, resultB] = await Promise.allSettled([retryA, retryB]);
    const fulfilled = [resultA, resultB].filter(
      (r) => r.status === "fulfilled",
    );
    const rejected = [resultA, resultB].filter((r) => r.status === "rejected");

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0]?.reason).toMatchObject({
      code: "INVALID_STATE_TRANSITION",
    });
    expect(executePayout).toHaveBeenCalledTimes(2);

    const settlement = await prisma.escrowSettlement.findUniqueOrThrow({
      where: { orderId: fixture.orderId },
    });

    expect(settlement.status).toBe("succeeded");
  });
});
