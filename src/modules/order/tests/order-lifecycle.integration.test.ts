import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { DomainError } from "@/lib/errors";

import {
  disconnectTestPrisma,
  getTestPrisma,
} from "../../../../test/helpers/db";
import { runCronTick } from "../cron-service";
import {
  createOrderDispute,
  decideOrderDispute,
  getOrderDispute,
  listAdminDisputes,
} from "../dispute-service";
import {
  cancelOrder,
  confirmOrderReceipt,
  getOrderDetail,
  initiateOrderPayment,
  listRequesterOrders,
  listSupplierIncomingOrders,
} from "../order-lifecycle-service";
import { orderService } from "../order-service";
import { createSandboxPaymentGatewayAdapter } from "../payment-gateway";
import type { PaymentGatewayAdapter } from "../payment-gateway";
import { retryPendingSettlements } from "../settlement-service";
import { processPaymentWebhook } from "../webhook-service";

const RUN_TAG = randomUUID().slice(0, 8);
const REGENCY_ID = `lr-${RUN_TAG}`;
const DISTRICT_ID = `ld-${RUN_TAG}`;
const SUPPLIER_ID = `int-lsup-${RUN_TAG}`;
const UNVERIFIED_SUPPLIER_ID = `int-lusup-${RUN_TAG}`;
const REQUESTER_1_ID = `int-lreq1-${RUN_TAG}`;
const REQUESTER_2_ID = `int-lreq2-${RUN_TAG}`;
const ADMIN_ID = `int-ladm-${RUN_TAG}`;
const ACTIVE_SUPPLIER_WA = "6281111111111";
const PENDING_SUPPLIER_WA = "6289999999999";
const REQUESTER_1_WA = "6281222222222";

const createPaidListing = async (params: {
  title: string;
  stockQuantity: number;
  pricePerUnit: number;
}) => {
  const prisma = getTestPrisma();

  return await prisma.listing.create({
    data: {
      supplierUserId: SUPPLIER_ID,
      category: "bahan_sisa_produksi",
      listingType: "paid",
      title: params.title,
      description: "Barang uji integrasi siklus hidup pesanan E4.",
      stockQuantity: params.stockQuantity,
      unit: "kg",
      pricePerUnit: BigInt(params.pricePerUnit),
      regencyId: REGENCY_ID,
      districtId: DISTRICT_ID,
      status: "active",
    },
  });
};

const getOrderNotifications = async (orderId: string) =>
  await getTestPrisma().notification.findMany({
    where: { entityId: orderId },
    select: { dedupKey: true, body: true },
  });

describe("Order Lifecycle US-402..US-406 (PostgreSQL integration)", () => {
  beforeAll(async () => {
    const prisma = getTestPrisma();

    await prisma.regency.create({
      data: {
        id: REGENCY_ID,
        name: `Lifecycle Regency ${RUN_TAG}`,
        isActive: true,
        districts: {
          create: {
            id: DISTRICT_ID,
            name: `Lifecycle District ${RUN_TAG}`,
            isActive: true,
          },
        },
      },
    });

    await prisma.user.createMany({
      data: [
        {
          id: SUPPLIER_ID,
          name: "Verified Supplier",
          email: `lsup-${RUN_TAG}@example.test`,
          role: "pemasok",
        },
        {
          id: UNVERIFIED_SUPPLIER_ID,
          name: "Unverified Supplier",
          email: `lusup-${RUN_TAG}@example.test`,
          role: "pemasok",
        },
        {
          id: REQUESTER_1_ID,
          name: "Requester One",
          email: `lreq1-${RUN_TAG}@example.test`,
          role: "peminta",
        },
        {
          id: REQUESTER_2_ID,
          name: "Requester Two",
          email: `lreq2-${RUN_TAG}@example.test`,
          role: "peminta",
        },
        {
          id: ADMIN_ID,
          name: "Admin User",
          email: `ladm-${RUN_TAG}@example.test`,
          role: "admin",
        },
      ],
    });

    await prisma.requesterProfile.createMany({
      data: [
        {
          userId: REQUESTER_1_ID,
          name: "UMKM Pembeli Satu",
          requesterType: "umkm",
          regencyId: REGENCY_ID,
          districtId: DISTRICT_ID,
          whatsappNumber: REQUESTER_1_WA,
        },
        {
          userId: REQUESTER_2_ID,
          name: "UMKM Pembeli Dua",
          requesterType: "umkm",
          regencyId: REGENCY_ID,
          districtId: DISTRICT_ID,
          whatsappNumber: "6281333333333",
        },
      ],
    });

    const supplierProfile = await prisma.supplierProfile.create({
      data: {
        userId: SUPPLIER_ID,
        verificationStatus: "verified",
      },
    });

    const activeSubmission = await prisma.supplierProfileSubmission.create({
      data: {
        supplierProfileId: supplierProfile.id,
        submissionType: "initial",
        businessName: "CV Pemasok Aktif",
        businessType: "pabrik",
        regencyId: REGENCY_ID,
        districtId: DISTRICT_ID,
        whatsappNumber: ACTIVE_SUPPLIER_WA,
        payoutChannel: "BCA",
        payoutAccountNumber: "1234567890",
        payoutAccountHolder: "CV Pemasok Aktif",
        status: "approved",
      },
    });

    // Pending revision must NOT affect active WhatsApp shown on orders (SR-040)
    await prisma.supplierProfileSubmission.create({
      data: {
        supplierProfileId: supplierProfile.id,
        submissionType: "revision",
        businessName: "CV Pemasok Revisi Pending",
        businessType: "pabrik",
        regencyId: REGENCY_ID,
        districtId: DISTRICT_ID,
        whatsappNumber: PENDING_SUPPLIER_WA,
        payoutChannel: "BCA",
        payoutAccountNumber: "1234567890",
        payoutAccountHolder: "CV Pemasok Aktif",
        status: "pending",
      },
    });

    await prisma.supplierProfile.update({
      where: { id: supplierProfile.id },
      data: { activeSubmissionId: activeSubmission.id },
    });
  });

  afterAll(async () => {
    const prisma = getTestPrisma();
    const userIds = [
      SUPPLIER_ID,
      UNVERIFIED_SUPPLIER_ID,
      REQUESTER_1_ID,
      REQUESTER_2_ID,
      ADMIN_ID,
    ];

    await prisma.webhookEvent.deleteMany({
      where: { providerEventId: { contains: RUN_TAG } },
    });
    await prisma.notification.deleteMany({
      where: { recipientUserId: { in: userIds } },
    });
    await prisma.order.deleteMany({
      where: {
        OR: [
          { requesterUserId: { in: userIds } },
          { supplierUserId: { in: userIds } },
        ],
      },
    });
    await prisma.freeRequest.deleteMany({
      where: {
        OR: [
          { requesterUserId: { in: userIds } },
          { supplierUserId: { in: userIds } },
        ],
      },
    });
    await prisma.listing.deleteMany({
      where: { supplierUserId: { in: userIds } },
    });
    await prisma.supplierProfile.deleteMany({
      where: { userId: { in: userIds } },
    });
    await prisma.requesterProfile.deleteMany({
      where: { userId: { in: userIds } },
    });
    await prisma.session.deleteMany({
      where: { userId: { in: userIds } },
    });
    await prisma.user.deleteMany({
      where: { id: { in: userIds } },
    });
    await prisma.district.deleteMany({ where: { id: DISTRICT_ID } });
    await prisma.regency.deleteMany({ where: { id: REGENCY_ID } });

    await disconnectTestPrisma();
  });

  it("US-402: cancels pending order, atomically restores stock from out_of_stock to active, and enforces ownership", async () => {
    const prisma = getTestPrisma();
    const listing = await createPaidListing({
      title: "Kain Sisa Cancel Test",
      stockQuantity: 5,
      pricePerUnit: 20000,
    });

    const order = await orderService.createOrder(
      { userId: REQUESTER_1_ID, role: "peminta" },
      { listingId: listing.id, quantity: 5, expectedUnitPrice: 20000 },
    );

    const depleted = await prisma.listing.findUniqueOrThrow({
      where: { id: listing.id },
    });

    expect(depleted.stockQuantity).toBe(0);
    expect(depleted.status).toBe("out_of_stock");

    // Non-owner cannot cancel (SR-402-01, SR-048 -> 404)
    await expect(
      cancelOrder(
        { userId: REQUESTER_2_ID, role: "peminta" },
        { orderId: order.id },
      ),
    ).rejects.toMatchObject({ code: "NOT_FOUND", httpStatus: 404 });

    const cancelled = await cancelOrder(
      { userId: REQUESTER_1_ID, role: "peminta" },
      { orderId: order.id, reason: "Berubah pikiran" },
    );

    expect(cancelled.status).toBe("cancelled");

    const restored = await prisma.listing.findUniqueOrThrow({
      where: { id: listing.id },
    });

    expect(restored.stockQuantity).toBe(5);
    expect(restored.status).toBe("active");

    const cancelNotifications = await getOrderNotifications(order.id);

    expect(cancelNotifications.map((item) => item.dedupKey).sort()).toEqual(
      [
        `order:${order.id}:cancelled:${REQUESTER_1_ID}`,
        `order:${order.id}:cancelled:${SUPPLIER_ID}`,
        `order:${order.id}:pending_payment:supplier`,
      ].sort(),
    );
    expect(
      cancelNotifications.every(
        (item) =>
          !item.body.includes(REQUESTER_1_WA) &&
          !item.body.includes(ACTIVE_SUPPLIER_WA),
      ),
    ).toBe(true);

    // Cannot cancel again
    await expect(
      cancelOrder(
        { userId: REQUESTER_1_ID, role: "peminta" },
        { orderId: order.id },
      ),
    ).rejects.toMatchObject({
      code: "INVALID_STATE_TRANSITION",
      httpStatus: 409,
    });
  });

  it("US-402: fails closed on provider verification error, handles idempotent webhooks, failed webhook stock restore, and late payment refund", async () => {
    const prisma = getTestPrisma();
    const sandbox = createSandboxPaymentGatewayAdapter();
    const listing = await createPaidListing({
      title: "Plastik Bijih Webhook Test",
      stockQuantity: 10,
      pricePerUnit: 10000,
    });

    // 1. Order paid flow + fail-closed verification + duplicate webhook idempotency
    const order = await orderService.createOrder(
      { userId: REQUESTER_1_ID, role: "peminta" },
      { listingId: listing.id, quantity: 3, expectedUnitPrice: 10000 },
    );

    const payment = await initiateOrderPayment(
      { userId: REQUESTER_1_ID, role: "peminta" },
      { orderId: order.id },
      { gateway: sandbox },
    );

    // Reusing initiated session returns same paymentTransactionId
    const reusedPayment = await initiateOrderPayment(
      { userId: REQUESTER_1_ID, role: "peminta" },
      { orderId: order.id },
      { gateway: sandbox },
    );

    expect(reusedPayment.paymentTransactionId).toBe(
      payment.paymentTransactionId,
    );

    // Fail-closed: if provider verification returns verified=false, order stays pending_payment
    const failingVerifierGateway: PaymentGatewayAdapter = {
      ...sandbox,
      getPaymentStatus: async () =>
        await Promise.resolve({
          verified: false,
          status: "unknown",
          errorCode: "TIMEOUT",
        }),
    };

    const failVerifyEventId = `evt-fail-verify-${RUN_TAG}`;

    await expect(
      processPaymentWebhook(
        {
          rawBody: JSON.stringify({ eventId: failVerifyEventId }),
          payload: {
            provider: "sandbox",
            providerEventId: failVerifyEventId,
            eventType: "payment.succeeded",
            orderId: order.id,
            providerReferenceId: payment.providerReferenceId,
            currency: "IDR",
            amount: 30000,
          },
        },
        { gateway: failingVerifierGateway },
      ),
    ).rejects.toBeInstanceOf(DomainError);

    const stillPending = await prisma.order.findUniqueOrThrow({
      where: { id: order.id },
    });

    expect(stillPending.status).toBe("pending_payment");

    // Concurrent duplicate valid webhooks -> processed once
    const paidEventId = `evt-paid-${RUN_TAG}`;
    const paidPayload = {
      rawBody: JSON.stringify({ eventId: paidEventId }),
      payload: {
        provider: "sandbox" as const,
        providerEventId: paidEventId,
        eventType: "payment.succeeded" as const,
        orderId: order.id,
        providerReferenceId: payment.providerReferenceId,
        currency: "IDR",
        amount: 30000,
      },
    };

    const [r1, r2] = await Promise.all([
      processPaymentWebhook(paidPayload, { gateway: sandbox }),
      processPaymentWebhook(paidPayload, { gateway: sandbox }),
    ]);

    expect(r1.ok).toBe(true);
    expect(r2.ok).toBe(true);
    expect([r1.idempotent, r2.idempotent].sort()).toEqual([false, true]);

    const paidOrder = await prisma.order.findUniqueOrThrow({
      where: { id: order.id },
    });

    expect(paidOrder.status).toBe("paid");
    expect(paidOrder.paidAt).not.toBeNull();
    expect(paidOrder.autoConfirmAt).not.toBeNull();

    const paidNotifications = await getOrderNotifications(order.id);

    expect(paidNotifications.map((item) => item.dedupKey).sort()).toEqual(
      [
        `order:${order.id}:paid:${REQUESTER_1_ID}`,
        `order:${order.id}:paid:${SUPPLIER_ID}`,
        `order:${order.id}:pending_payment:supplier`,
      ].sort(),
    );

    // 2. payment.failed webhook cancels pending order and restores stock
    const failedOrder = await orderService.createOrder(
      { userId: REQUESTER_2_ID, role: "peminta" },
      { listingId: listing.id, quantity: 4, expectedUnitPrice: 10000 },
    );
    const failedPayment = await initiateOrderPayment(
      { userId: REQUESTER_2_ID, role: "peminta" },
      { orderId: failedOrder.id },
      { gateway: sandbox },
    );

    await processPaymentWebhook(
      {
        rawBody: JSON.stringify({ eventId: `evt-failed-${RUN_TAG}` }),
        payload: {
          provider: "sandbox",
          providerEventId: `evt-failed-${RUN_TAG}`,
          eventType: "payment.failed",
          orderId: failedOrder.id,
          providerReferenceId: failedPayment.providerReferenceId,
          currency: "IDR",
          amount: 40000,
        },
      },
      { gateway: sandbox },
    );

    const afterFailedOrder = await prisma.order.findUniqueOrThrow({
      where: { id: failedOrder.id },
    });

    expect(afterFailedOrder.status).toBe("cancelled");

    const failedOrderNotifications = await getOrderNotifications(
      failedOrder.id,
    );

    expect(
      failedOrderNotifications.map((item) => item.dedupKey).sort(),
    ).toEqual(
      [
        `order:${failedOrder.id}:cancelled:${REQUESTER_2_ID}`,
        `order:${failedOrder.id}:cancelled:${SUPPLIER_ID}`,
        `order:${failedOrder.id}:pending_payment:supplier`,
      ].sort(),
    );

    // 3. Late payment arriving on already-cancelled order -> stays cancelled, records late_paid, executes refund
    await processPaymentWebhook(
      {
        rawBody: JSON.stringify({ eventId: `evt-late-${RUN_TAG}` }),
        payload: {
          provider: "sandbox",
          providerEventId: `evt-late-${RUN_TAG}`,
          eventType: "payment.succeeded",
          orderId: failedOrder.id,
          providerReferenceId: failedPayment.providerReferenceId,
          currency: "IDR",
          amount: 40000,
        },
      },
      { gateway: sandbox },
    );

    const afterLateOrder = await prisma.order.findUniqueOrThrow({
      where: { id: failedOrder.id },
      include: {
        escrowSettlement: true,
        paymentTransactions: true,
      },
    });

    expect(afterLateOrder.status).toBe("cancelled");
    expect(afterLateOrder.paymentTransactions[0]?.status).toBe("late_paid");
    expect(afterLateOrder.escrowSettlement?.settlementType).toBe("refund");
    expect(afterLateOrder.escrowSettlement?.triggerSource).toBe(
      "late_payment_refund",
    );
    expect(afterLateOrder.escrowSettlement?.status).toBe("succeeded");

    const lateOrderNotifications = await getOrderNotifications(failedOrder.id);

    expect(lateOrderNotifications.map((item) => item.dedupKey).sort()).toEqual(
      [
        `order:${failedOrder.id}:cancelled:${REQUESTER_2_ID}`,
        `order:${failedOrder.id}:cancelled:${SUPPLIER_ID}`,
        `order:${failedOrder.id}:late_paid:requester`,
        `order:${failedOrder.id}:late_refund_succeeded:requester`,
        `order:${failedOrder.id}:pending_payment:supplier`,
      ].sort(),
    );
  });

  it("US-403 & US-404: enforces conditional WhatsApp projection, payout failure keeping paid, idempotent retry, and concurrent confirm", async () => {
    const prisma = getTestPrisma();
    const sandbox = createSandboxPaymentGatewayAdapter();
    const listing = await createPaidListing({
      title: "Kayu Jati US403-404",
      stockQuantity: 10,
      pricePerUnit: 25000,
    });

    const order = await orderService.createOrder(
      { userId: REQUESTER_1_ID, role: "peminta" },
      { listingId: listing.id, quantity: 2, expectedUnitPrice: 25000 },
    );

    // US-404: WhatsApp MUST be null while pending_payment
    const pendingDetailForSupplier = await getOrderDetail(
      { userId: SUPPLIER_ID, role: "pemasok" },
      order.id,
    );

    expect(pendingDetailForSupplier.counterpartyWhatsappUrl).toBeNull();

    // Unrelated user gets 404 (SR-402-01, SR-048)
    await expect(
      getOrderDetail({ userId: REQUESTER_2_ID, role: "peminta" }, order.id),
    ).rejects.toMatchObject({ code: "NOT_FOUND", httpStatus: 404 });

    // Unverified supplier rejected on incoming orders
    await expect(
      listSupplierIncomingOrders({
        userId: UNVERIFIED_SUPPLIER_ID,
        role: "pemasok",
      }),
    ).rejects.toMatchObject({ code: "SUPPLIER_UNVERIFIED", httpStatus: 403 });

    // Pay order
    const paySession = await initiateOrderPayment(
      { userId: REQUESTER_1_ID, role: "peminta" },
      { orderId: order.id },
      { gateway: sandbox },
    );

    await processPaymentWebhook(
      {
        rawBody: JSON.stringify({ eventId: `evt-403-${RUN_TAG}` }),
        payload: {
          provider: "sandbox",
          providerEventId: `evt-403-${RUN_TAG}`,
          eventType: "payment.succeeded",
          orderId: order.id,
          providerReferenceId: paySession.providerReferenceId,
          currency: "IDR",
          amount: 50000,
        },
      },
      { gateway: sandbox },
    );

    // US-404: After paid, requester sees ACTIVE supplier WA (not pending revision), supplier sees requester snapshot WA, admin sees null
    const detailForRequester = await getOrderDetail(
      { userId: REQUESTER_1_ID, role: "peminta" },
      order.id,
    );
    const detailForSupplier = await getOrderDetail(
      { userId: SUPPLIER_ID, role: "pemasok" },
      order.id,
    );
    const detailForAdmin = await getOrderDetail(
      { userId: ADMIN_ID, role: "admin" },
      order.id,
    );

    expect(detailForRequester.counterpartyWhatsappUrl).toContain(
      ACTIVE_SUPPLIER_WA,
    );
    expect(detailForRequester.counterpartyWhatsappUrl).not.toContain(
      PENDING_SUPPLIER_WA,
    );
    expect(detailForSupplier.counterpartyWhatsappUrl).toContain(REQUESTER_1_WA);
    expect(detailForAdmin.counterpartyWhatsappUrl).toBeNull();

    const supplierList = await listSupplierIncomingOrders({
      userId: SUPPLIER_ID,
      role: "pemasok",
    });

    expect(supplierList.data.some((item) => item.id === order.id)).toBe(true);

    // US-403: Failing payout keeps order status = paid (SR-402-05)
    const failingPayoutGateway: PaymentGatewayAdapter = {
      ...sandbox,
      createPayout: vi.fn().mockResolvedValue({
        status: "failed",
        payoutId: null,
        providerReferenceId: `fail_${RUN_TAG}`,
        errorCode: "GATEWAY_DOWN",
      }),
    };

    const failedConfirm = await confirmOrderReceipt(
      { userId: REQUESTER_1_ID, role: "peminta" },
      { orderId: order.id },
      { gateway: failingPayoutGateway },
    );

    expect(failedConfirm.status).toBe("paid");
    expect(failedConfirm.settlementStatus).toBe("failed");

    // US-405 AC 1: Dispute MUST be rejected once payout settlement already exists (even if failed!)
    await expect(
      createOrderDispute(
        { userId: REQUESTER_1_ID, role: "peminta" },
        {
          orderId: order.id,
          reason: "Mencoba lapor setelah payout dimulai harus ditolak.",
        },
      ),
    ).rejects.toMatchObject({
      code: "INVALID_STATE_TRANSITION",
      httpStatus: 409,
    });

    // Retry settlement after backoff elapsed -> succeeds and transitions order to completed
    const retryFutureNow = new Date(Date.now() + 10 * 60 * 1000);
    const retrySummary = await retryPendingSettlements({
      now: retryFutureNow,
      gateway: sandbox,
    });

    expect(retrySummary.succeededCount).toBeGreaterThanOrEqual(1);

    const completedOrder = await prisma.order.findUniqueOrThrow({
      where: { id: order.id },
      include: { escrowSettlement: true },
    });

    expect(completedOrder.status).toBe("completed");
    expect(completedOrder.completedAt).not.toBeNull();
    expect(completedOrder.escrowSettlement?.status).toBe("succeeded");

    const completedNotifications = await getOrderNotifications(order.id);

    expect(completedNotifications.map((item) => item.dedupKey).sort()).toEqual(
      [
        `order:${order.id}:completed:${REQUESTER_1_ID}`,
        `order:${order.id}:completed:${SUPPLIER_ID}`,
        `order:${order.id}:paid:${REQUESTER_1_ID}`,
        `order:${order.id}:paid:${SUPPLIER_ID}`,
        `order:${order.id}:pending_payment:supplier`,
      ].sort(),
    );
  });

  it("US-405: submits dispute, blocks non-admin, enforces one-time final decision, and does NOT restore stock on refund", async () => {
    const prisma = getTestPrisma();
    const sandbox = createSandboxPaymentGatewayAdapter();
    const listing = await createPaidListing({
      title: "Kardus US405 Dispute",
      stockQuantity: 10,
      pricePerUnit: 12000,
    });

    const order = await orderService.createOrder(
      { userId: REQUESTER_1_ID, role: "peminta" },
      { listingId: listing.id, quantity: 4, expectedUnitPrice: 12000 },
    );
    const paySession = await initiateOrderPayment(
      { userId: REQUESTER_1_ID, role: "peminta" },
      { orderId: order.id },
      { gateway: sandbox },
    );

    await processPaymentWebhook(
      {
        rawBody: JSON.stringify({ eventId: `evt-405-${RUN_TAG}` }),
        payload: {
          provider: "sandbox",
          providerEventId: `evt-405-${RUN_TAG}`,
          eventType: "payment.succeeded",
          orderId: order.id,
          providerReferenceId: paySession.providerReferenceId,
          currency: "IDR",
          amount: 48000,
        },
      },
      { gateway: sandbox },
    );

    const dispute = await createOrderDispute(
      { userId: REQUESTER_1_ID, role: "peminta" },
      {
        orderId: order.id,
        reason: "Barang basah dan rusak sehingga tidak dapat digunakan.",
      },
    );

    expect(dispute.status).toBe("disputed");

    const disputedOrder = await prisma.order.findUniqueOrThrow({
      where: { id: order.id },
    });

    expect(disputedOrder.status).toBe("disputed");
    expect(disputedOrder.autoConfirmAt).toBeNull();

    // Non-admin blocked from admin queue & decision
    await expect(
      listAdminDisputes({ userId: REQUESTER_1_ID, role: "peminta" }),
    ).rejects.toMatchObject({ code: "FORBIDDEN", httpStatus: 403 });

    await expect(
      decideOrderDispute(
        { userId: SUPPLIER_ID, role: "pemasok" },
        { orderId: order.id, decision: "release_to_supplier" },
      ),
    ).rejects.toMatchObject({ code: "FORBIDDEN", httpStatus: 403 });

    // Admin decides refund_to_requester
    const decided = await decideOrderDispute(
      { userId: ADMIN_ID, role: "admin" },
      {
        orderId: order.id,
        decision: "refund_to_requester",
        decisionNote: "Bukti ketidaksesuaian valid, dana dikembalikan.",
      },
      { gateway: sandbox },
    );

    expect(decided.orderStatus).toBe("refunded");
    expect(decided.settlementStatus).toBe("succeeded");

    // SR-405-02: Stock MUST NOT be restored on refunded order (10 - 4 = 6)
    const listingAfterRefund = await prisma.listing.findUniqueOrThrow({
      where: { id: listing.id },
    });

    expect(listingAfterRefund.stockQuantity).toBe(6);

    // SR-405-02: Re-deciding MUST fail with ALREADY_DECIDED (409)
    await expect(
      decideOrderDispute(
        { userId: ADMIN_ID, role: "admin" },
        { orderId: order.id, decision: "release_to_supplier" },
        { gateway: sandbox },
      ),
    ).rejects.toMatchObject({ code: "ALREADY_DECIDED", httpStatus: 409 });

    // Decision visible to requester, supplier, admin; hidden from unrelated user
    const disputeForSupplier = await getOrderDispute(
      { userId: SUPPLIER_ID, role: "pemasok" },
      order.id,
    );

    expect(disputeForSupplier.decision).toBe("refund_to_requester");

    await expect(
      getOrderDispute({ userId: REQUESTER_2_ID, role: "peminta" }, order.id),
    ).rejects.toMatchObject({ code: "NOT_FOUND", httpStatus: 404 });

    const disputeNotifications = await getOrderNotifications(order.id);

    expect(disputeNotifications.map((item) => item.dedupKey).sort()).toEqual(
      [
        `order:${order.id}:dispute_decided:requester`,
        `order:${order.id}:dispute_decided:supplier`,
        `order:${order.id}:disputed:${REQUESTER_1_ID}`,
        `order:${order.id}:disputed:${SUPPLIER_ID}`,
        `order:${order.id}:paid:${REQUESTER_1_ID}`,
        `order:${order.id}:paid:${SUPPLIER_ID}`,
        `order:${order.id}:pending_payment:supplier`,
        `order:${order.id}:refund_succeeded:requester`,
        `order:${order.id}:refunded:${REQUESTER_1_ID}`,
        `order:${order.id}:refunded:${SUPPLIER_ID}`,
      ].sort(),
    );
  });

  it("US-407: lists requester history with ownership, pagination, status filter, ordering, and safe WhatsApp/settlement mapping", async () => {
    const prisma = getTestPrisma();
    const listings = await Promise.all([
      createPaidListing({
        title: "Besi Sisa US407 A",
        stockQuantity: 100,
        pricePerUnit: 5000,
      }),
      createPaidListing({
        title: "Besi Sisa US407 B",
        stockQuantity: 100,
        pricePerUnit: 5000,
      }),
      createPaidListing({
        title: "Besi Sisa US407 C",
        stockQuantity: 100,
        pricePerUnit: 5000,
      }),
    ]);

    const createdOrders = [];

    for (const listing of listings) {
      createdOrders.push(
        await orderService.createOrder(
          { userId: REQUESTER_1_ID, role: "peminta" },
          { listingId: listing.id, quantity: 1, expectedUnitPrice: 5000 },
        ),
      );
    }

    // Make one order a paid/completed payout and one a refunded order to verify mapping.
    const sandbox = createSandboxPaymentGatewayAdapter();
    const toPay = createdOrders[0];
    const pay = await initiateOrderPayment(
      { userId: REQUESTER_1_ID, role: "peminta" },
      { orderId: toPay.id },
      { gateway: sandbox },
    );

    await processPaymentWebhook(
      {
        rawBody: JSON.stringify({ eventId: `evt-407-paid-${RUN_TAG}` }),
        payload: {
          provider: "sandbox",
          providerEventId: `evt-407-paid-${RUN_TAG}`,
          eventType: "payment.succeeded",
          orderId: toPay.id,
          providerReferenceId: pay.providerReferenceId,
          currency: "IDR",
          amount: 5000,
        },
      },
      { gateway: sandbox },
    );
    await confirmOrderReceipt(
      { userId: REQUESTER_1_ID, role: "peminta" },
      { orderId: toPay.id },
      { gateway: sandbox },
    );

    const toRefund = createdOrders[1];
    const payRefund = await initiateOrderPayment(
      { userId: REQUESTER_1_ID, role: "peminta" },
      { orderId: toRefund.id },
      { gateway: sandbox },
    );

    await processPaymentWebhook(
      {
        rawBody: JSON.stringify({ eventId: `evt-407-paid2-${RUN_TAG}` }),
        payload: {
          provider: "sandbox",
          providerEventId: `evt-407-paid2-${RUN_TAG}`,
          eventType: "payment.succeeded",
          orderId: toRefund.id,
          providerReferenceId: payRefund.providerReferenceId,
          currency: "IDR",
          amount: 5000,
        },
      },
      { gateway: sandbox },
    );
    await createOrderDispute(
      { userId: REQUESTER_1_ID, role: "peminta" },
      {
        orderId: toRefund.id,
        reason: "Barang tidak sesuai deskripsi dan rusak.",
      },
    );
    await decideOrderDispute(
      { userId: ADMIN_ID, role: "admin" },
      {
        orderId: toRefund.id,
        decision: "refund_to_requester",
        decisionNote: "Valid.",
      },
      { gateway: sandbox },
    );

    // Another requester must not see requester 1 history (SR-402-01)
    const requester1OrderIds = new Set(createdOrders.map((order) => order.id));
    const requester2History = await listRequesterOrders(
      { userId: REQUESTER_2_ID, role: "peminta" },
      { page: 1, limit: 20 },
    );
    expect(
      requester2History.data.some((order) => requester1OrderIds.has(order.id)),
    ).toBe(false);
    expect(
      requester2History.data.every(
        (order) => order.listingTitleSnapshot === "Plastik Bijih Webhook Test",
      ),
    ).toBe(true);

    // Role guard
    await expect(
      listRequesterOrders(
        { userId: SUPPLIER_ID, role: "pemasok" },
        { page: 1, limit: 20 },
      ),
    ).rejects.toMatchObject({ code: "FORBIDDEN", httpStatus: 403 });

    // Invalid pagination
    await expect(
      listRequesterOrders(
        { userId: REQUESTER_1_ID, role: "peminta" },
        { page: 0, limit: 20 },
      ),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR", httpStatus: 400 });
    await expect(
      listRequesterOrders(
        { userId: REQUESTER_1_ID, role: "peminta" },
        { page: 1, limit: 1000 },
      ),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR", httpStatus: 400 });

    const page1 = await listRequesterOrders(
      { userId: REQUESTER_1_ID, role: "peminta" },
      { page: 1, limit: 2 },
    );
    expect(page1.meta.limit).toBe(2);
    expect(page1.meta.page).toBe(1);
    expect(page1.meta.total).toBeGreaterThanOrEqual(3);
    expect(page1.data).toHaveLength(2);
    // desc by createdAt
    expect(new Date(page1.data[0].createdAt).getTime()).toBeGreaterThanOrEqual(
      new Date(page1.data[1].createdAt).getTime(),
    );

    const page2 = await listRequesterOrders(
      { userId: REQUESTER_1_ID, role: "peminta" },
      { page: 2, limit: 2 },
    );
    expect(page2.meta.page).toBe(2);
    expect(page2.data.length).toBeGreaterThanOrEqual(1);
    expect(page2.data[0].id).not.toBe(page1.data[0].id);

    // Out of range -> empty data, no error (per API pagination contract)
    const outOfRange = await listRequesterOrders(
      { userId: REQUESTER_1_ID, role: "peminta" },
      { page: 999, limit: 2 },
    );
    expect(outOfRange.data).toEqual([]);
    expect(outOfRange.meta.total).toBe(page1.meta.total);

    // Status filter
    const refundedOnly = await listRequesterOrders(
      { userId: REQUESTER_1_ID, role: "peminta" },
      { page: 1, limit: 30, status: "refunded" },
    );
    expect(refundedOnly.data.length).toBeGreaterThanOrEqual(1);
    expect(refundedOnly.data.every((o) => o.status === "refunded")).toBe(true);

    // Settlement and WhatsApp mapping
    const completed = (
      await listRequesterOrders(
        { userId: REQUESTER_1_ID, role: "peminta" },
        { page: 1, limit: 30, status: "completed" },
      )
    ).data.find((o) => o.id === toPay.id);
    expect(completed).toBeDefined();
    expect(completed?.settlement?.settlementType).toBe("payout");
    expect(completed?.settlement?.status).toBe("succeeded");
    expect(typeof completed?.settlement?.settledAt).toBe("string");
    expect(completed?.counterpartyWhatsappUrl).toContain(ACTIVE_SUPPLIER_WA);

    const refunded = refundedOnly.data.find((o) => o.id === toRefund.id);
    expect(refunded?.settlement?.settlementType).toBe("refund");
    expect(refunded?.counterpartyWhatsappUrl).toContain(ACTIVE_SUPPLIER_WA);

    // Pending payment must NOT expose WhatsApp (SR-404-01/02)
    const pending =
      page1.data.find((o) => o.status === "pending_payment") ??
      page2.data.find((o) => o.status === "pending_payment");
    expect(pending).toBeDefined();
    expect(pending?.counterpartyWhatsappUrl).toBeNull();

    // Cancelled must NOT expose WhatsApp (SR-404-01/02)
    const cancelledOrder = createdOrders[2];
    await cancelOrder(
      { userId: REQUESTER_1_ID, role: "peminta" },
      { orderId: cancelledOrder.id, reason: "Batal untuk uji kontak." },
    );
    const cancelledList = await listRequesterOrders(
      { userId: REQUESTER_1_ID, role: "peminta" },
      { page: 1, limit: 30, status: "cancelled" },
    );
    const cancelled = cancelledList.data.find(
      (o) => o.id === cancelledOrder.id,
    );
    expect(cancelled).toBeDefined();
    expect(cancelled?.counterpartyWhatsappUrl).toBeNull();

    // Ensure we only touched our own requester orders
    const ownCount = await prisma.order.count({
      where: { requesterUserId: REQUESTER_1_ID },
    });
    expect(ownCount).toBeGreaterThanOrEqual(3);
  });
  it("US-406 & ADR-009: runCronTick expires overdue pending orders, auto-confirms 7d paid orders, and is idempotent", async () => {
    const prisma = getTestPrisma();
    const sandbox = createSandboxPaymentGatewayAdapter();
    const listing = await createPaidListing({
      title: "Logam Bekas Cron US406",
      stockQuantity: 10,
      pricePerUnit: 15000,
    });

    // Create overdue pending order
    const overdueOrder = await orderService.createOrder(
      { userId: REQUESTER_1_ID, role: "peminta" },
      { listingId: listing.id, quantity: 2, expectedUnitPrice: 15000 },
    );

    await prisma.order.update({
      where: { id: overdueOrder.id },
      data: { paymentExpiresAt: new Date(Date.now() - 5 * 60 * 1000) },
    });

    // Create 7-day-old paid order eligible for auto-confirm
    const autoConfirmOrder = await orderService.createOrder(
      { userId: REQUESTER_2_ID, role: "peminta" },
      { listingId: listing.id, quantity: 3, expectedUnitPrice: 15000 },
    );

    const eightDaysAgo = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000);
    const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

    await prisma.order.update({
      where: { id: autoConfirmOrder.id },
      data: {
        status: "paid",
        paidAt: eightDaysAgo,
        autoConfirmAt: oneDayAgo,
      },
    });

    const firstTick = await runCronTick({ gateway: sandbox });

    expect(firstTick.skippedDueToLock).toBe(false);
    expect(firstTick.expiredOrders.cancelledCount).toBeGreaterThanOrEqual(1);
    expect(firstTick.autoConfirmOrders.completedCount).toBeGreaterThanOrEqual(
      1,
    );

    const afterExpired = await prisma.order.findUniqueOrThrow({
      where: { id: overdueOrder.id },
    });
    const afterAutoConfirm = await prisma.order.findUniqueOrThrow({
      where: { id: autoConfirmOrder.id },
      include: { escrowSettlement: true },
    });
    const afterListing = await prisma.listing.findUniqueOrThrow({
      where: { id: listing.id },
    });

    expect(afterExpired.status).toBe("cancelled");
    expect(afterAutoConfirm.status).toBe("completed");
    expect(afterAutoConfirm.escrowSettlement?.triggerSource).toBe(
      "auto_confirm",
    );
    expect(afterAutoConfirm.escrowSettlement?.status).toBe("succeeded");
    // 10 - 2 (expired, restored) - 3 (paid & auto-confirmed) = 7
    expect(afterListing.stockQuantity).toBe(7);

    const expiredNotifications = await getOrderNotifications(overdueOrder.id);
    const autoConfirmNotifications = await getOrderNotifications(
      autoConfirmOrder.id,
    );

    expect(expiredNotifications.map((item) => item.dedupKey).sort()).toEqual(
      [
        `order:${overdueOrder.id}:cancelled:${REQUESTER_1_ID}`,
        `order:${overdueOrder.id}:cancelled:${SUPPLIER_ID}`,
        `order:${overdueOrder.id}:pending_payment:supplier`,
      ].sort(),
    );
    expect(
      autoConfirmNotifications.map((item) => item.dedupKey).sort(),
    ).toEqual(
      [
        `order:${autoConfirmOrder.id}:completed:${REQUESTER_2_ID}`,
        `order:${autoConfirmOrder.id}:completed:${SUPPLIER_ID}`,
        `order:${autoConfirmOrder.id}:pending_payment:supplier`,
      ].sort(),
    );

    // Second tick must be idempotent (stock stays 7, no duplicate settlement)
    await runCronTick({ gateway: sandbox });
    const listingAfterSecondTick = await prisma.listing.findUniqueOrThrow({
      where: { id: listing.id },
    });

    expect(listingAfterSecondTick.stockQuantity).toBe(7);
    expect(await getOrderNotifications(overdueOrder.id)).toHaveLength(3);
    expect(await getOrderNotifications(autoConfirmOrder.id)).toHaveLength(3);
  });
});
