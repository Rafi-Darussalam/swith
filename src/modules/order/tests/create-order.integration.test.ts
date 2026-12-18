import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { DomainError } from "@/lib/errors";
import { logSecurityEvent } from "@/lib/logger";
import { reserveListingStockForOrderTx } from "@/modules/listing/listing-stock";

import {
  disconnectTestPrisma,
  getTestPrisma,
} from "../../../../test/helpers/db";
import {
  expireOverduePendingOrderTx,
  expireOverduePendingOrdersForRequesterTx,
} from "../order-expiry";
import {
  createOrderService,
  generateOrderCode,
  orderService,
} from "../order-service";

const RUN_TAG = randomUUID().slice(0, 8);
const REGENCY_ID = `or-${RUN_TAG}`;
const DISTRICT_ID = `od-${RUN_TAG}`;
const SUPPLIER_ID = `int-osup-${RUN_TAG}`;
const REQUESTER_A_ID = `int-oreqa-${RUN_TAG}`;
const REQUESTER_B_ID = `int-oreqb-${RUN_TAG}`;
const REQUESTER_C_ID = `int-oreqc-${RUN_TAG}`;
const REQUESTER_D_ID = `int-oreqd-${RUN_TAG}`;
const REQUESTER_E_ID = `int-oreqe-${RUN_TAG}`;
const REQUESTER_H_ID = `int-oreqh-${RUN_TAG}`;
const REQUESTER_I_ID = `int-oreqi-${RUN_TAG}`;
const REQUESTER_SNAP_ID = `int-oreqs-${RUN_TAG}`;

const ALL_REQUESTER_IDS = [
  REQUESTER_A_ID,
  REQUESTER_B_ID,
  REQUESTER_C_ID,
  REQUESTER_D_ID,
  REQUESTER_E_ID,
  REQUESTER_H_ID,
  REQUESTER_I_ID,
  REQUESTER_SNAP_ID,
] as const;

const createPaidListing = async (params: {
  title: string;
  stockQuantity: number;
  pricePerUnit: number;
  status?: "active" | "out_of_stock" | "closed";
}) => {
  const prisma = getTestPrisma();

  return await prisma.listing.create({
    data: {
      supplierUserId: SUPPLIER_ID,
      category: "bahan_sisa_produksi",
      listingType: "paid",
      title: params.title,
      description:
        "Barang sisa produksi berkualitas untuk pengujian integrasi.",
      stockQuantity: params.stockQuantity,
      unit: "kg",
      pricePerUnit: BigInt(params.pricePerUnit),
      regencyId: REGENCY_ID,
      districtId: DISTRICT_ID,
      status: params.status ?? "active",
      closedAt: params.status === "closed" ? new Date() : null,
    },
  });
};

describe("Create Order US-401 (PostgreSQL integration)", () => {
  beforeAll(async () => {
    const prisma = getTestPrisma();

    await prisma.regency.create({
      data: {
        id: REGENCY_ID,
        name: `Order Regency ${RUN_TAG}`,
        isActive: true,
        districts: {
          create: {
            id: DISTRICT_ID,
            name: `Order District ${RUN_TAG}`,
            isActive: true,
          },
        },
      },
    });

    await prisma.user.createMany({
      data: [
        {
          id: SUPPLIER_ID,
          name: "Order Supplier",
          email: `osup-${RUN_TAG}@example.test`,
          role: "pemasok",
        },
        ...ALL_REQUESTER_IDS.map((id, index) => ({
          id,
          name: `Order Requester ${index + 1}`,
          email: `oreq-${index + 1}-${RUN_TAG}@example.test`,
          role: "peminta" as const,
        })),
      ],
    });

    await prisma.requesterProfile.createMany({
      data: ALL_REQUESTER_IDS.map((userId, index) => ({
        userId,
        name: `UMKM Peminta ${index + 1}`,
        requesterType: "umkm",
        regencyId: REGENCY_ID,
        districtId: DISTRICT_ID,
        whatsappNumber: `62812000000${index + 1}`,
      })),
    });
  });

  afterAll(async () => {
    const prisma = getTestPrisma();
    const allUserIds = [SUPPLIER_ID, ...ALL_REQUESTER_IDS];

    await prisma.notification.deleteMany({
      where: { recipientUserId: { in: allUserIds } },
    });

    await prisma.order.deleteMany({
      where: { supplierUserId: SUPPLIER_ID },
    });

    await prisma.listing.deleteMany({
      where: { supplierUserId: SUPPLIER_ID },
    });

    await prisma.requesterProfile.deleteMany({
      where: { userId: { in: [...ALL_REQUESTER_IDS] } },
    });

    await prisma.user.deleteMany({
      where: { id: { in: allUserIds } },
    });

    await prisma.district.deleteMany({ where: { id: DISTRICT_ID } });
    await prisma.regency.deleteMany({ where: { id: REGENCY_ID } });

    await disconnectTestPrisma();
  });

  it("Test A: two concurrent requesters ordering last stock of 1 yields 1 success and 1 STOCK_INSUFFICIENT", async () => {
    const prisma = getTestPrisma();
    const listing = await createPaidListing({
      title: `Test A Last Stock ${RUN_TAG}`,
      stockQuantity: 1,
      pricePerUnit: 15_000,
    });

    const results = await Promise.allSettled([
      orderService.createOrder(
        { userId: REQUESTER_A_ID, role: "peminta" },
        { listingId: listing.id, quantity: 1, expectedUnitPrice: 15_000 },
      ),
      orderService.createOrder(
        { userId: REQUESTER_B_ID, role: "peminta" },
        { listingId: listing.id, quantity: 1, expectedUnitPrice: 15_000 },
      ),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0].reason).toBeInstanceOf(DomainError);
    expect((rejected[0].reason as DomainError).code).toBe("STOCK_INSUFFICIENT");

    const updatedListing = await prisma.listing.findUniqueOrThrow({
      where: { id: listing.id },
    });

    expect(updatedListing.stockQuantity).toBe(0);
    expect(updatedListing.status).toBe("out_of_stock");

    const orderCount = await prisma.order.count({
      where: { listingId: listing.id },
    });
    expect(orderCount).toBe(1);
  });

  it("Test B: two concurrent orders of 3 on stock 6 both succeed and set status to out_of_stock", async () => {
    const prisma = getTestPrisma();
    const listing = await createPaidListing({
      title: `Test B Exhaust Stock ${RUN_TAG}`,
      stockQuantity: 6,
      pricePerUnit: 10_000,
    });

    const results = await Promise.allSettled([
      orderService.createOrder(
        { userId: REQUESTER_A_ID, role: "peminta" },
        { listingId: listing.id, quantity: 3, expectedUnitPrice: 10_000 },
      ),
      orderService.createOrder(
        { userId: REQUESTER_B_ID, role: "peminta" },
        { listingId: listing.id, quantity: 3, expectedUnitPrice: 10_000 },
      ),
    ]);

    expect(results.every((r) => r.status === "fulfilled")).toBe(true);

    const updatedListing = await prisma.listing.findUniqueOrThrow({
      where: { id: listing.id },
    });

    expect(updatedListing.stockQuantity).toBe(0);
    expect(updatedListing.status).toBe("out_of_stock");
  });

  it("Test C: one requester can hold at most 3 pending_payment orders across listings", async () => {
    const prisma = getTestPrisma();
    const listings = await Promise.all([
      createPaidListing({
        title: `Test C Listing 1 ${RUN_TAG}`,
        stockQuantity: 5,
        pricePerUnit: 12_000,
      }),
      createPaidListing({
        title: `Test C Listing 2 ${RUN_TAG}`,
        stockQuantity: 5,
        pricePerUnit: 12_000,
      }),
      createPaidListing({
        title: `Test C Listing 3 ${RUN_TAG}`,
        stockQuantity: 5,
        pricePerUnit: 12_000,
      }),
      createPaidListing({
        title: `Test C Listing 4 ${RUN_TAG}`,
        stockQuantity: 5,
        pricePerUnit: 12_000,
      }),
    ]);

    for (let i = 0; i < 3; i += 1) {
      const order = await orderService.createOrder(
        { userId: REQUESTER_C_ID, role: "peminta" },
        { listingId: listings[i].id, quantity: 1, expectedUnitPrice: 12_000 },
      );

      expect(order.status).toBe("pending_payment");
      expect(order.createdAt).toBeTruthy();
    }

    await expect(
      orderService.createOrder(
        { userId: REQUESTER_C_ID, role: "peminta" },
        { listingId: listings[3].id, quantity: 1, expectedUnitPrice: 12_000 },
      ),
    ).rejects.toMatchObject({
      code: "QUOTA_EXCEEDED",
      httpStatus: 422,
    } satisfies Partial<DomainError>);

    const pendingCount = await prisma.order.count({
      where: {
        requesterUserId: REQUESTER_C_ID,
        status: "pending_payment",
      },
    });
    expect(pendingCount).toBe(3);
  });

  it("Test D: concurrent duplicate orders by same requester on same listing allow only 1 and partial unique index enforces it", async () => {
    const prisma = getTestPrisma();
    const listing = await createPaidListing({
      title: `Test D Same Listing ${RUN_TAG}`,
      stockQuantity: 10,
      pricePerUnit: 20_000,
    });

    const results = await Promise.allSettled([
      orderService.createOrder(
        { userId: REQUESTER_D_ID, role: "peminta" },
        { listingId: listing.id, quantity: 1, expectedUnitPrice: 20_000 },
      ),
      orderService.createOrder(
        { userId: REQUESTER_D_ID, role: "peminta" },
        { listingId: listing.id, quantity: 1, expectedUnitPrice: 20_000 },
      ),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect((rejected[0].reason as DomainError).code).toBe("QUOTA_EXCEEDED");

    // Verify partial unique index directly at PostgreSQL level
    await expect(
      prisma.order.create({
        data: {
          orderCode: `SW-DUP-${RUN_TAG}`,
          listingId: listing.id,
          supplierUserId: SUPPLIER_ID,
          requesterUserId: REQUESTER_D_ID,
          quantity: 1,
          unitPriceSnapshot: BigInt(20_000),
          totalAmount: BigInt(20_000),
          listingTitleSnapshot: listing.title,
          listingUnitSnapshot: listing.unit,
          requesterNameSnapshot: "UMKM Test",
          requesterTypeSnapshot: "umkm",
          requesterRegencyNameSnapshot: "Regency",
          requesterDistrictNameSnapshot: "District",
          requesterWhatsappSnapshot: "628120000004",
          status: "pending_payment",
          paymentExpiresAt: new Date(Date.now() + 60 * 60 * 1000),
        },
      }),
    ).rejects.toThrow(
      /uq_order_one_pending_per_requester_listing|Unique constraint/u,
    );
  });

  it("Test E: requester with 2 pending orders sending 2 concurrent orders on different listings gets at most 3 total", async () => {
    const prisma = getTestPrisma();
    const listings = await Promise.all([
      createPaidListing({
        title: `Test E Listing 1 ${RUN_TAG}`,
        stockQuantity: 5,
        pricePerUnit: 10_000,
      }),
      createPaidListing({
        title: `Test E Listing 2 ${RUN_TAG}`,
        stockQuantity: 5,
        pricePerUnit: 10_000,
      }),
      createPaidListing({
        title: `Test E Listing 3 ${RUN_TAG}`,
        stockQuantity: 5,
        pricePerUnit: 10_000,
      }),
      createPaidListing({
        title: `Test E Listing 4 ${RUN_TAG}`,
        stockQuantity: 5,
        pricePerUnit: 10_000,
      }),
    ]);

    await orderService.createOrder(
      { userId: REQUESTER_E_ID, role: "peminta" },
      { listingId: listings[0].id, quantity: 1, expectedUnitPrice: 10_000 },
    );
    await orderService.createOrder(
      { userId: REQUESTER_E_ID, role: "peminta" },
      { listingId: listings[1].id, quantity: 1, expectedUnitPrice: 10_000 },
    );

    const results = await Promise.allSettled([
      orderService.createOrder(
        { userId: REQUESTER_E_ID, role: "peminta" },
        { listingId: listings[2].id, quantity: 1, expectedUnitPrice: 10_000 },
      ),
      orderService.createOrder(
        { userId: REQUESTER_E_ID, role: "peminta" },
        { listingId: listings[3].id, quantity: 1, expectedUnitPrice: 10_000 },
      ),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect((rejected[0].reason as DomainError).code).toBe("QUOTA_EXCEEDED");

    const pendingCount = await prisma.order.count({
      where: {
        requesterUserId: REQUESTER_E_ID,
        status: "pending_payment",
      },
    });
    expect(pendingCount).toBe(3);
  });

  it("Test F: rejects with PRICE_CHANGED without modifying stock or creating order when price changed", async () => {
    const prisma = getTestPrisma();
    const listing = await createPaidListing({
      title: `Test F Price Changed ${RUN_TAG}`,
      stockQuantity: 8,
      pricePerUnit: 15_000,
    });

    await prisma.listing.update({
      where: { id: listing.id },
      data: { pricePerUnit: BigInt(17_500) },
    });

    await expect(
      orderService.createOrder(
        { userId: REQUESTER_SNAP_ID, role: "peminta" },
        { listingId: listing.id, quantity: 2, expectedUnitPrice: 15_000 },
      ),
    ).rejects.toMatchObject({
      code: "PRICE_CHANGED",
      httpStatus: 409,
      details: { currentUnitPrice: 17_500 },
    } satisfies Partial<DomainError>);

    const afterListing = await prisma.listing.findUniqueOrThrow({
      where: { id: listing.id },
    });
    expect(afterListing.stockQuantity).toBe(8);

    const orderCount = await prisma.order.count({
      where: { listingId: listing.id },
    });
    expect(orderCount).toBe(0);
  });

  it("Test G: rolls back reserved stock when order insert fails inside the transaction", async () => {
    const prisma = getTestPrisma();
    const listing = await createPaidListing({
      title: `Test G Rollback ${RUN_TAG}`,
      stockQuantity: 4,
      pricePerUnit: 10_000,
    });

    const failingOrderService = createOrderService({
      runInTransaction: async (callback) =>
        await prisma.$transaction(
          async (tx) =>
            await callback({
              lockRequesterAccount: async (userId) => {
                const rows = await tx.$queryRaw<Array<{ id: string }>>`
                SELECT id FROM "user" WHERE id = ${userId} FOR UPDATE
              `;

                return rows.length > 0;
              },
              findRequesterProfile: async (userId) => {
                const profile = await tx.requesterProfile.findUnique({
                  where: { userId },
                  select: {
                    name: true,
                    requesterType: true,
                    whatsappNumber: true,
                    regency: { select: { name: true } },
                    district: { select: { name: true } },
                  },
                });

                if (profile === null) {
                  return null;
                }

                return {
                  name: profile.name,
                  requesterType: profile.requesterType,
                  whatsappNumber: profile.whatsappNumber,
                  regencyName: profile.regency.name,
                  districtName: profile.district.name,
                };
              },
              expireOverdueOrdersAndLockListings: async (params) =>
                await expireOverduePendingOrdersForRequesterTx(tx, params),
              countActivePendingOrders: async (userId) =>
                await tx.order.count({
                  where: { requesterUserId: userId, status: "pending_payment" },
                }),
              hasActivePendingOrderForListing: async ({
                requesterUserId,
                listingId,
              }) => {
                const existing = await tx.order.findFirst({
                  where: {
                    requesterUserId,
                    listingId,
                    status: "pending_payment",
                  },
                  select: { id: true },
                });

                return existing !== null;
              },
              reserveListingStock: async (params) =>
                await reserveListingStockForOrderTx(tx, params),
              insertOrderAndNotification: async () => {
                throw new Error("Simulated order insert failure");
              },
            }),
        ),
      now: () => new Date(),
      generateOrderCode,
      logSecurityEvent,
    });

    await expect(
      failingOrderService.createOrder(
        { userId: REQUESTER_SNAP_ID, role: "peminta" },
        { listingId: listing.id, quantity: 4, expectedUnitPrice: 10_000 },
      ),
    ).rejects.toThrow("Simulated order insert failure");

    const afterListing = await prisma.listing.findUniqueOrThrow({
      where: { id: listing.id },
    });
    expect(afterListing.stockQuantity).toBe(4);
    expect(afterListing.status).toBe("active");
  });

  it("Test H: expires overdue pending order, restores stock once, and allows new order on same listing", async () => {
    const prisma = getTestPrisma();
    const listing = await createPaidListing({
      title: `Test H Expired Order ${RUN_TAG}`,
      stockQuantity: 3,
      pricePerUnit: 14_000,
    });

    const t0 = new Date("2026-12-16T01:00:00.000Z");
    const firstOrder = await orderService.createOrder(
      { userId: REQUESTER_H_ID, role: "peminta" },
      { listingId: listing.id, quantity: 3, expectedUnitPrice: 14_000 },
      { now: t0 },
    );

    const depletedListing = await prisma.listing.findUniqueOrThrow({
      where: { id: listing.id },
    });
    expect(depletedListing.stockQuantity).toBe(0);
    expect(depletedListing.status).toBe("out_of_stock");

    // 61 minutes later: first order is expired
    const tExpired = new Date(t0.getTime() + 61 * 60 * 1000);
    const secondOrder = await orderService.createOrder(
      { userId: REQUESTER_H_ID, role: "peminta" },
      { listingId: listing.id, quantity: 2, expectedUnitPrice: 14_000 },
      { now: tExpired },
    );

    expect(secondOrder.id).not.toBe(firstOrder.id);
    expect(secondOrder.status).toBe("pending_payment");

    const oldOrderRow = await prisma.order.findUniqueOrThrow({
      where: { id: firstOrder.id },
    });
    expect(oldOrderRow.status).toBe("cancelled");
    expect(oldOrderRow.cancelledAt).toEqual(tExpired);
    expect(oldOrderRow.cancelReason).toBeTruthy();

    // Stock restored from 0 -> 3 once, then decremented by 2 -> 1
    const afterListing = await prisma.listing.findUniqueOrThrow({
      where: { id: listing.id },
    });
    expect(afterListing.stockQuantity).toBe(1);
    expect(afterListing.status).toBe("active");

    const pendingCount = await prisma.order.count({
      where: {
        requesterUserId: REQUESTER_H_ID,
        listingId: listing.id,
        status: "pending_payment",
      },
    });
    expect(pendingCount).toBe(1);
  });

  it("Test I: expiring an overdue order on a closed listing restores stock while keeping listing status closed", async () => {
    const prisma = getTestPrisma();
    const listing = await createPaidListing({
      title: `Test I Closed Listing ${RUN_TAG}`,
      stockQuantity: 5,
      pricePerUnit: 11_000,
    });

    const t0 = new Date("2026-12-16T02:00:00.000Z");
    const order = await orderService.createOrder(
      { userId: REQUESTER_I_ID, role: "peminta" },
      { listingId: listing.id, quantity: 3, expectedUnitPrice: 11_000 },
      { now: t0 },
    );

    // Supplier closes the listing while order is pending_payment
    await prisma.listing.update({
      where: { id: listing.id },
      data: {
        status: "closed",
        closedAt: new Date(t0.getTime() + 5 * 60 * 1000),
      },
    });

    const tExpired = new Date(t0.getTime() + 61 * 60 * 1000);

    // Expire overdue order via shared transaction-aware helper
    await prisma.$transaction(async (tx) => {
      const orderRow = await tx.order.findUniqueOrThrow({
        where: { id: order.id },
        select: {
          id: true,
          orderCode: true,
          listingId: true,
          supplierUserId: true,
          requesterUserId: true,
          quantity: true,
          listingTitleSnapshot: true,
        },
      });

      const firstExpiry = await expireOverduePendingOrderTx(tx, {
        order: orderRow,
        now: tExpired,
      });
      expect(firstExpiry.expired).toBe(true);

      // Second call must be idempotent and NOT restore stock again
      const secondExpiry = await expireOverduePendingOrderTx(tx, {
        order: orderRow,
        now: tExpired,
      });
      expect(secondExpiry.expired).toBe(false);
    });

    const afterOrder = await prisma.order.findUniqueOrThrow({
      where: { id: order.id },
    });
    expect(afterOrder.status).toBe("cancelled");

    const afterListing = await prisma.listing.findUniqueOrThrow({
      where: { id: listing.id },
    });
    expect(afterListing.stockQuantity).toBe(5);
    expect(afterListing.status).toBe("closed");
  });

  it("enforces DB check constraints, preserves snapshots after mutations, and creates supplier notification", async () => {
    const prisma = getTestPrisma();
    const listing = await createPaidListing({
      title: `Test Snapshot & Constraints ${RUN_TAG}`,
      stockQuantity: 5,
      pricePerUnit: 18_000,
    });

    const created = await orderService.createOrder(
      { userId: REQUESTER_SNAP_ID, role: "peminta" },
      { listingId: listing.id, quantity: 2, expectedUnitPrice: 18_000 },
    );

    // Mutate listing price and requester profile after order creation
    await prisma.listing.update({
      where: { id: listing.id },
      data: { title: "Judul Baru", pricePerUnit: BigInt(99_000) },
    });
    await prisma.requesterProfile.update({
      where: { userId: REQUESTER_SNAP_ID },
      data: { name: "Nama Baru", whatsappNumber: "6289999999999" },
    });

    const storedOrder = await prisma.order.findUniqueOrThrow({
      where: { id: created.id },
    });
    expect(storedOrder.unitPriceSnapshot).toBe(BigInt(18_000));
    expect(storedOrder.totalAmount).toBe(BigInt(36_000));
    expect(storedOrder.listingTitleSnapshot).toBe(
      `Test Snapshot & Constraints ${RUN_TAG}`,
    );
    expect(storedOrder.requesterNameSnapshot).toBe("UMKM Peminta 8");
    expect(storedOrder.requesterWhatsappSnapshot).toBe("628120000008");

    // Verify supplier notification was created atomically without WhatsApp
    const notification = await prisma.notification.findUnique({
      where: { dedupKey: `order:${created.id}:pending_payment:supplier` },
    });
    expect(notification).not.toBeNull();
    expect(notification?.recipientUserId).toBe(SUPPLIER_ID);
    expect(notification?.body).not.toContain("628120000008");

    // Verify chk_listings_stock_non_negative at DB level
    await expect(
      prisma.$executeRaw`UPDATE "listings" SET "stock_quantity" = -1 WHERE id = ${listing.id}::uuid`,
    ).rejects.toThrow(/chk_listings_stock_non_negative|check constraint/u);
  });
});
