import { describe, expect, it, vi } from "vitest";

import type { Prisma } from "@/generated/prisma/client";
import { DomainError } from "@/lib/errors";
import { createSafeActionRunner } from "@/lib/safe-action";
import { reserveListingStockForOrderTx } from "@/modules/listing/listing-stock";
import type { LockedListingRecord } from "@/modules/listing/listing-stock";

import {
  createOrderInputSchema,
  ORDER_PAYMENT_WINDOW_MS,
  ORDER_QUANTITY_MAX,
} from "./order-schema";
import { createOrderService } from "./order-service";
import type {
  CreateOrderTransactionOps,
  OrderServiceDependencies,
  RequesterProfileSnapshotSource,
} from "./order-service";

const VALID_LISTING_ID = "0193d8b4-7c2a-7b10-9e4f-1a2b3c4d5e6f";
const REQUESTER_USER_ID = "user-requester-1";
const SUPPLIER_USER_ID = "user-supplier-1";
const FIXED_NOW = new Date("2026-12-16T04:00:00.000Z");

const createBaseListing = (
  overrides?: Partial<LockedListingRecord>,
): LockedListingRecord => ({
  id: VALID_LISTING_ID,
  supplierUserId: SUPPLIER_USER_ID,
  listingType: "paid",
  title: "Kain Perca Katun Combed 30s",
  unit: "kg",
  pricePerUnit: BigInt(15_000),
  stockQuantity: 10,
  status: "active",
  ...overrides,
});

const createBaseProfile = (
  overrides?: Partial<RequesterProfileSnapshotSource>,
): RequesterProfileSnapshotSource => ({
  name: "UMKM Jahit Mandiri",
  requesterType: "umkm",
  whatsappNumber: "6281234567890",
  regencyName: "Kota Bandung",
  districtName: "Coblong",
  ...overrides,
});

const createTestHarness = (overrides?: {
  ops?: Partial<CreateOrderTransactionOps>;
  listing?: LockedListingRecord | null;
  profile?: RequesterProfileSnapshotSource | null;
}) => {
  const listing =
    overrides?.listing === undefined ? createBaseListing() : overrides.listing;
  const profile =
    overrides?.profile === undefined ? createBaseProfile() : overrides.profile;

  const lockedListings = new Map<string, LockedListingRecord>();

  if (listing !== null) {
    lockedListings.set(listing.id, listing);
  }

  const ops: CreateOrderTransactionOps = {
    lockRequesterAccount: vi.fn(async () => true),
    findRequesterProfile: vi.fn(async () => profile),
    expireOverdueOrdersAndLockListings: vi.fn(async () => lockedListings),
    countActivePendingOrders: vi.fn(async () => 0),
    hasActivePendingOrderForListing: vi.fn(async () => false),
    reserveListingStock: vi.fn(async ({ listing: target, quantity }) => ({
      remainingStock: target.stockQuantity - quantity,
      nextStatus:
        target.stockQuantity - quantity === 0 ? "out_of_stock" : "active",
    })),
    insertOrderAndNotification: vi.fn(async (params) => ({
      id: "0193d8c1-44aa-7120-8c33-9f8e7d6c5b4a",
      orderCode: params.orderCode,
      quantity: params.quantity,
      unitPriceSnapshot: params.unitPriceSnapshot,
      totalAmount: params.totalAmount,
      listingTitleSnapshot: params.listingTitleSnapshot,
      listingUnitSnapshot: params.listingUnitSnapshot,
      paymentExpiresAt: params.paymentExpiresAt,
      createdAt: FIXED_NOW,
    })),
    ...overrides?.ops,
  };

  const deps: OrderServiceDependencies = {
    runInTransaction: vi.fn(async (callback) => await callback(ops)),
    now: () => FIXED_NOW,
    generateOrderCode: () => "SW-20261216-AB12",
    logSecurityEvent: vi.fn(),
  };

  return {
    service: createOrderService(deps),
    ops,
    deps,
  };
};

describe("createOrderInputSchema", () => {
  it("accepts valid order input", () => {
    const result = createOrderInputSchema.safeParse({
      listingId: VALID_LISTING_ID,
      quantity: 5,
      expectedUnitPrice: 15_000,
    });

    expect(result.success).toBe(true);
  });

  it("rejects invalid UUID", () => {
    const result = createOrderInputSchema.safeParse({
      listingId: "not-a-valid-uuid",
      quantity: 1,
      expectedUnitPrice: 1000,
    });

    expect(result.success).toBe(false);
  });

  it("rejects zero, negative, decimal, and above-maximum quantity", () => {
    const invalidQuantities = [0, -1, -100, 1.5, ORDER_QUANTITY_MAX + 1];

    for (const quantity of invalidQuantities) {
      const result = createOrderInputSchema.safeParse({
        listingId: VALID_LISTING_ID,
        quantity,
        expectedUnitPrice: 1000,
      });

      expect(result.success).toBe(false);
    }
  });

  it("rejects zero, negative, decimal, and unsafe expectedUnitPrice", () => {
    const invalidPrices = [
      0,
      -500,
      1000.5,
      Number.MAX_SAFE_INTEGER + 1,
      Number.POSITIVE_INFINITY,
    ];

    for (const expectedUnitPrice of invalidPrices) {
      const result = createOrderInputSchema.safeParse({
        listingId: VALID_LISTING_ID,
        quantity: 1,
        expectedUnitPrice,
      });

      expect(result.success).toBe(false);
    }
  });

  it("rejects unknown extra fields with strictObject", () => {
    const extraFieldPayloads = [
      { totalAmount: 1 },
      { status: "paid" },
      { requesterUserId: "spoofed-user" },
      { supplierUserId: "spoofed-supplier" },
      { role: "admin" },
      { unitPriceSnapshot: 1 },
    ];

    for (const extra of extraFieldPayloads) {
      const result = createOrderInputSchema.safeParse({
        listingId: VALID_LISTING_ID,
        quantity: 2,
        expectedUnitPrice: 15_000,
        ...extra,
      });

      expect(result.success).toBe(false);
    }
  });
});

describe("createOrderService", () => {
  it("throws FORBIDDEN when role is not peminta (SR-401-01)", async () => {
    const { service, deps } = createTestHarness();

    for (const role of ["pemasok", "admin"] as const) {
      await expect(
        service.createOrder(
          { userId: REQUESTER_USER_ID, role },
          {
            listingId: VALID_LISTING_ID,
            quantity: 1,
            expectedUnitPrice: 15_000,
          },
        ),
      ).rejects.toMatchObject({
        code: "FORBIDDEN",
        httpStatus: 403,
      } satisfies Partial<DomainError>);
    }

    expect(deps.runInTransaction).not.toHaveBeenCalled();
  });

  it("throws PROFILE_INCOMPLETE when requester profile is missing or blank (SR-401-01)", async () => {
    const missingProfileHarness = createTestHarness({ profile: null });

    await expect(
      missingProfileHarness.service.createOrder(
        { userId: REQUESTER_USER_ID, role: "peminta" },
        {
          listingId: VALID_LISTING_ID,
          quantity: 1,
          expectedUnitPrice: 15_000,
        },
      ),
    ).rejects.toMatchObject({
      code: "PROFILE_INCOMPLETE",
      httpStatus: 403,
    } satisfies Partial<DomainError>);

    const blankFieldHarness = createTestHarness({
      profile: createBaseProfile({ whatsappNumber: "   " }),
    });

    await expect(
      blankFieldHarness.service.createOrder(
        { userId: REQUESTER_USER_ID, role: "peminta" },
        {
          listingId: VALID_LISTING_ID,
          quantity: 1,
          expectedUnitPrice: 15_000,
        },
      ),
    ).rejects.toMatchObject({
      code: "PROFILE_INCOMPLETE",
      httpStatus: 403,
    } satisfies Partial<DomainError>);
  });

  it("throws NOT_FOUND when listing does not exist", async () => {
    const { service } = createTestHarness({ listing: null });

    await expect(
      service.createOrder(
        { userId: REQUESTER_USER_ID, role: "peminta" },
        {
          listingId: VALID_LISTING_ID,
          quantity: 1,
          expectedUnitPrice: 15_000,
        },
      ),
    ).rejects.toMatchObject({
      code: "NOT_FOUND",
      httpStatus: 404,
    } satisfies Partial<DomainError>);
  });

  it("rejects ordering own listing with FORBIDDEN", async () => {
    const { service, ops } = createTestHarness({
      listing: createBaseListing({ supplierUserId: REQUESTER_USER_ID }),
    });

    await expect(
      service.createOrder(
        { userId: REQUESTER_USER_ID, role: "peminta" },
        {
          listingId: VALID_LISTING_ID,
          quantity: 1,
          expectedUnitPrice: 15_000,
        },
      ),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      httpStatus: 403,
    } satisfies Partial<DomainError>);

    expect(ops.reserveListingStock).not.toHaveBeenCalled();
  });

  it("rejects free listings or listings without valid price (SR-401-01)", async () => {
    const freeHarness = createTestHarness({
      listing: createBaseListing({ listingType: "free", pricePerUnit: null }),
    });

    await expect(
      freeHarness.service.createOrder(
        { userId: REQUESTER_USER_ID, role: "peminta" },
        {
          listingId: VALID_LISTING_ID,
          quantity: 1,
          expectedUnitPrice: 15_000,
        },
      ),
    ).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
      httpStatus: 400,
    } satisfies Partial<DomainError>);
  });

  it("rejects closed and out_of_stock listings (SR-401-01)", async () => {
    const closedHarness = createTestHarness({
      listing: createBaseListing({ status: "closed" }),
    });

    await expect(
      closedHarness.service.createOrder(
        { userId: REQUESTER_USER_ID, role: "peminta" },
        {
          listingId: VALID_LISTING_ID,
          quantity: 1,
          expectedUnitPrice: 15_000,
        },
      ),
    ).rejects.toMatchObject({
      code: "INVALID_STATE_TRANSITION",
      httpStatus: 409,
    } satisfies Partial<DomainError>);

    const outOfStockHarness = createTestHarness({
      listing: createBaseListing({ status: "out_of_stock", stockQuantity: 0 }),
    });

    await expect(
      outOfStockHarness.service.createOrder(
        { userId: REQUESTER_USER_ID, role: "peminta" },
        {
          listingId: VALID_LISTING_ID,
          quantity: 1,
          expectedUnitPrice: 15_000,
        },
      ),
    ).rejects.toMatchObject({
      code: "STOCK_INSUFFICIENT",
      httpStatus: 409,
    } satisfies Partial<DomainError>);
  });

  it("rejects when stock is insufficient", async () => {
    const { service, ops } = createTestHarness({
      listing: createBaseListing({ stockQuantity: 3 }),
    });

    await expect(
      service.createOrder(
        { userId: REQUESTER_USER_ID, role: "peminta" },
        {
          listingId: VALID_LISTING_ID,
          quantity: 4,
          expectedUnitPrice: 15_000,
        },
      ),
    ).rejects.toMatchObject({
      code: "STOCK_INSUFFICIENT",
      httpStatus: 409,
    } satisfies Partial<DomainError>);

    expect(ops.reserveListingStock).not.toHaveBeenCalled();
    expect(ops.insertOrderAndNotification).not.toHaveBeenCalled();
  });

  it("rejects with PRICE_CHANGED and currentUnitPrice when price changed (SR-401-02)", async () => {
    const { service, ops } = createTestHarness({
      listing: createBaseListing({ pricePerUnit: BigInt(16_500) }),
    });

    await expect(
      service.createOrder(
        { userId: REQUESTER_USER_ID, role: "peminta" },
        {
          listingId: VALID_LISTING_ID,
          quantity: 2,
          expectedUnitPrice: 15_000,
        },
      ),
    ).rejects.toMatchObject({
      code: "PRICE_CHANGED",
      httpStatus: 409,
      details: { currentUnitPrice: 16_500 },
    } satisfies Partial<DomainError>);

    expect(ops.reserveListingStock).not.toHaveBeenCalled();
    expect(ops.insertOrderAndNotification).not.toHaveBeenCalled();
  });

  it("enforces max 1 pending order per listing and max 3 per requester (SR-043)", async () => {
    const sameListingHarness = createTestHarness({
      ops: {
        hasActivePendingOrderForListing: vi.fn(async () => true),
      },
    });

    await expect(
      sameListingHarness.service.createOrder(
        { userId: REQUESTER_USER_ID, role: "peminta" },
        {
          listingId: VALID_LISTING_ID,
          quantity: 1,
          expectedUnitPrice: 15_000,
        },
      ),
    ).rejects.toMatchObject({
      code: "QUOTA_EXCEEDED",
      httpStatus: 422,
    } satisfies Partial<DomainError>);

    const maxThreeHarness = createTestHarness({
      ops: {
        countActivePendingOrders: vi.fn(async () => 3),
      },
    });

    await expect(
      maxThreeHarness.service.createOrder(
        { userId: REQUESTER_USER_ID, role: "peminta" },
        {
          listingId: VALID_LISTING_ID,
          quantity: 1,
          expectedUnitPrice: 15_000,
        },
      ),
    ).rejects.toMatchObject({
      code: "QUOTA_EXCEEDED",
      httpStatus: 422,
    } satisfies Partial<DomainError>);
  });

  it("calculates total from server price and stores listing and requester snapshots (SR-401-02, SR-045)", async () => {
    const { service, ops } = createTestHarness({
      listing: createBaseListing({
        title: "Benang Polyester",
        unit: "roll",
        pricePerUnit: BigInt(25_000),
        stockQuantity: 5,
      }),
      profile: createBaseProfile({
        name: "Budi Santoso",
        requesterType: "pengrajin",
        regencyName: "Kabupaten Garut",
        districtName: "Tarogong Kidul",
        whatsappNumber: "6281999888777",
      }),
    });

    const output = await service.createOrder(
      { userId: REQUESTER_USER_ID, role: "peminta" },
      {
        listingId: VALID_LISTING_ID,
        quantity: 4,
        expectedUnitPrice: 25_000,
      },
    );

    expect(ops.lockRequesterAccount).toHaveBeenCalledWith(REQUESTER_USER_ID);
    expect(ops.reserveListingStock).toHaveBeenCalledWith({
      listing: expect.objectContaining({ id: VALID_LISTING_ID }),
      quantity: 4,
    });

    expect(ops.insertOrderAndNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        orderCode: "SW-20261216-AB12",
        listingId: VALID_LISTING_ID,
        supplierUserId: SUPPLIER_USER_ID,
        requesterUserId: REQUESTER_USER_ID,
        quantity: 4,
        unitPriceSnapshot: BigInt(25_000),
        totalAmount: BigInt(100_000),
        listingTitleSnapshot: "Benang Polyester",
        listingUnitSnapshot: "roll",
        requesterNameSnapshot: "Budi Santoso",
        requesterTypeSnapshot: "pengrajin",
        requesterRegencyNameSnapshot: "Kabupaten Garut",
        requesterDistrictNameSnapshot: "Tarogong Kidul",
        requesterWhatsappSnapshot: "6281999888777",
        paymentExpiresAt: new Date(
          FIXED_NOW.getTime() + ORDER_PAYMENT_WINDOW_MS,
        ),
      }),
    );

    expect(output).toEqual({
      id: "0193d8c1-44aa-7120-8c33-9f8e7d6c5b4a",
      orderCode: "SW-20261216-AB12",
      status: "pending_payment",
      quantity: 4,
      unitPriceSnapshot: 25_000,
      totalAmount: 100_000,
      listingTitleSnapshot: "Benang Polyester",
      listingUnitSnapshot: "roll",
      paymentExpiresAt: new Date(
        FIXED_NOW.getTime() + ORDER_PAYMENT_WINDOW_MS,
      ).toISOString(),
      createdAt: FIXED_NOW.toISOString(),
    });
  });

  it("propagates insert failure so transaction rolls back and maps unique index violation to QUOTA_EXCEEDED", async () => {
    const dbFailureHarness = createTestHarness({
      ops: {
        insertOrderAndNotification: vi.fn(async () => {
          throw new Error("DB insert failed");
        }),
      },
    });

    await expect(
      dbFailureHarness.service.createOrder(
        { userId: REQUESTER_USER_ID, role: "peminta" },
        {
          listingId: VALID_LISTING_ID,
          quantity: 1,
          expectedUnitPrice: 15_000,
        },
      ),
    ).rejects.toThrow("DB insert failed");

    const uniqueViolationError = Object.assign(
      new Error(
        "Unique constraint failed on the constraint: `uq_order_one_pending_per_requester_listing`",
      ),
      { code: "P2002" },
    );
    const uniqueViolationHarness = createTestHarness({
      ops: {
        insertOrderAndNotification: vi.fn(async () => {
          throw uniqueViolationError;
        }),
      },
    });

    await expect(
      uniqueViolationHarness.service.createOrder(
        { userId: REQUESTER_USER_ID, role: "peminta" },
        {
          listingId: VALID_LISTING_ID,
          quantity: 1,
          expectedUnitPrice: 15_000,
        },
      ),
    ).rejects.toMatchObject({
      code: "QUOTA_EXCEEDED",
      httpStatus: 422,
    } satisfies Partial<DomainError>);
  });
});

describe("reserveListingStockForOrderTx", () => {
  it("transitions listing status to out_of_stock when remaining stock becomes zero", async () => {
    const updateMany = vi.fn(async () => ({ count: 1 }));
    const mockTx = {
      listing: { updateMany },
    } as unknown as Prisma.TransactionClient;

    const result = await reserveListingStockForOrderTx(mockTx, {
      listing: createBaseListing({ stockQuantity: 3 }),
      quantity: 3,
    });

    expect(result).toEqual({
      remainingStock: 0,
      nextStatus: "out_of_stock",
    });
    expect(updateMany).toHaveBeenCalledWith({
      where: {
        id: VALID_LISTING_ID,
        status: "active",
        stockQuantity: { gte: 3 },
      },
      data: {
        stockQuantity: { decrement: 3 },
        status: "out_of_stock",
        version: { increment: 1 },
      },
    });
  });

  it("keeps listing status active when remaining stock is positive", async () => {
    const updateMany = vi.fn(async () => ({ count: 1 }));
    const mockTx = {
      listing: { updateMany },
    } as unknown as Prisma.TransactionClient;

    const result = await reserveListingStockForOrderTx(mockTx, {
      listing: createBaseListing({ stockQuantity: 5 }),
      quantity: 2,
    });

    expect(result).toEqual({
      remainingStock: 3,
      nextStatus: "active",
    });
    expect(updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: "active",
        }),
      }),
    );
  });
});

describe("createOrder safe action guard contract", () => {
  it("rejects untrusted origin, unauthenticated user, non-peminta role, and extra fields", async () => {
    const validInput = {
      listingId: VALID_LISTING_ID,
      quantity: 1,
      expectedUnitPrice: 15_000,
    };

    const makeRunner = (options: {
      origin?: string;
      sessionUserId?: string | null;
      role?: "peminta" | "pemasok" | "admin" | null;
    }) =>
      createSafeActionRunner({
        getHeaders: () =>
          new Headers(
            options.origin === undefined ? {} : { origin: options.origin },
          ),
        getSessionUserId: () => options.sessionUserId ?? null,
        findUserRole: () => options.role ?? null,
        getTrustedOrigins: () => ["http://localhost:3000"],
        logSecurityEvent: vi.fn(),
      });

    const invalidOriginResult = await makeRunner({
      origin: "https://evil.example",
      sessionUserId: REQUESTER_USER_ID,
      role: "peminta",
    }).executeSafeAction(
      {
        actionName: "createOrder",
        roles: ["peminta"],
        schema: createOrderInputSchema,
        handler: vi.fn(),
      },
      validInput,
    );

    expect(invalidOriginResult).toEqual({
      ok: false,
      error: {
        code: "INVALID_ORIGIN",
        message: expect.any(String),
      },
    });

    const unauthResult = await makeRunner({
      origin: "http://localhost:3000",
      sessionUserId: null,
    }).executeSafeAction(
      {
        actionName: "createOrder",
        roles: ["peminta"],
        schema: createOrderInputSchema,
        handler: vi.fn(),
      },
      validInput,
    );

    expect(unauthResult).toEqual({
      ok: false,
      error: {
        code: "UNAUTHENTICATED",
        message: expect.any(String),
      },
    });

    const pemasokResult = await makeRunner({
      origin: "http://localhost:3000",
      sessionUserId: SUPPLIER_USER_ID,
      role: "pemasok",
    }).executeSafeAction(
      {
        actionName: "createOrder",
        roles: ["peminta"],
        schema: createOrderInputSchema,
        handler: vi.fn(),
      },
      validInput,
    );

    expect(pemasokResult).toEqual({
      ok: false,
      error: {
        code: "FORBIDDEN",
        message: expect.any(String),
      },
    });
  });
});

describe("listRequesterOrdersQuerySchema (US-407)", () => {
  it("applies defaults and accepts valid status filter", async () => {
    const { listRequesterOrdersQuerySchema } = await import("./order-schema");
    const parsed = listRequesterOrdersQuerySchema.parse({});
    expect(parsed.page).toBe(1);
    expect(parsed.limit).toBe(20);

    const filtered = listRequesterOrdersQuerySchema.parse({
      page: "2",
      limit: "30",
      status: "paid",
    });
    expect(filtered).toEqual({ page: 2, limit: 30, status: "paid" });
  });

  it("rejects invalid page/limit (SR-407-01)", async () => {
    const { listRequesterOrdersQuerySchema } = await import("./order-schema");
    expect(listRequesterOrdersQuerySchema.safeParse({ page: 0 }).success).toBe(
      false,
    );
    expect(listRequesterOrdersQuerySchema.safeParse({ page: -1 }).success).toBe(
      false,
    );
    expect(
      listRequesterOrdersQuerySchema.safeParse({ page: 1.2 }).success,
    ).toBe(false);
    expect(listRequesterOrdersQuerySchema.safeParse({ limit: 0 }).success).toBe(
      false,
    );
    expect(
      listRequesterOrdersQuerySchema.safeParse({ limit: 31 }).success,
    ).toBe(false);
    expect(
      listRequesterOrdersQuerySchema.safeParse({ limit: 1000 }).success,
    ).toBe(false);
    expect(
      listRequesterOrdersQuerySchema.safeParse({ status: "bogus" }).success,
    ).toBe(false);
  });
});
