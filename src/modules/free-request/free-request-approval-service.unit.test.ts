import { describe, expect, it } from "vitest";

import type { LockedFreeRequestListing } from "@/modules/listing";

import { createFreeRequestService } from "./free-request-service";
import type {
  FreeRequestApprovalUnitOfWork,
  FreeRequestServiceDependencies,
} from "./free-request-service";

const SUPPLIER = { userId: "supplier-1", role: "pemasok" as const };
const NOW = new Date("2026-12-15T10:00:00.000Z");
const LISTING: LockedFreeRequestListing = {
  id: "0193d8b4-7c2a-7b10-9e4f-1a2b3c4d5e6f",
  supplierUserId: SUPPLIER.userId,
  listingType: "free",
  status: "active",
  stockQuantity: 10,
  version: 7,
  title: "Sisa kain",
  unit: "kg",
};
const REQUEST = {
  id: "0193d8b4-7c2a-7b10-9e4f-1a2b3c4d5e70",
  listingId: LISTING.id,
  supplierUserId: SUPPLIER.userId,
  requesterUserId: "requester-1",
  quantity: 3,
  status: "pending" as const,
  expiresAt: new Date("2026-12-20T10:00:00.000Z"),
};

const createHarness = (
  options: {
    listing?: LockedFreeRequestListing | null;
    request?: FreeRequestApprovalUnitOfWork["freeRequest"];
    dependencyOverrides?: Partial<FreeRequestServiceDependencies>;
    failStockUpdate?: boolean;
  } = {},
) => {
  const state = {
    stockCalls: [] as unknown[],
    approvedCalls: [] as Date[],
    expiredCalls: [] as Date[],
    historyCalls: [] as unknown[],
    events: [] as Parameters<
      FreeRequestServiceDependencies["logSecurityEvent"]
    >[0][],
    unitOfWorkCalls: 0,
  };
  const unitOfWork: FreeRequestApprovalUnitOfWork = {
    listing: options.listing === undefined ? LISTING : options.listing,
    freeRequest: options.request === undefined ? REQUEST : options.request,
    decrementListingStock: async (params) => {
      state.stockCalls.push(params);
      return !(options.failStockUpdate ?? false);
    },
    approvePendingRequest: async (decidedAt) => {
      state.approvedCalls.push(decidedAt);
      return true;
    },
    rejectPendingRequest: async () => false,
    cancelApprovedRequest: async () => false,
    restoreListingStock: async () => false,
    expirePendingRequest: async (expiredAt) => {
      state.expiredCalls.push(expiredAt);
      return true;
    },
    cancelPendingRequest: async () => false,
    createStatusHistory: async (params) => {
      state.historyCalls.push(params);
    },
  };
  const dependencies: FreeRequestServiceDependencies = {
    withCreationUnitOfWork: async () => {
      throw new Error("Creation UOW must not be used by approval");
    },
    withApprovalUnitOfWork: async (_id, operation) => {
      state.unitOfWorkCalls += 1;
      return await operation(unitOfWork);
    },
    checkRateLimit: async () => ({
      allowed: true,
      unavailable: false,
      retryAfterSeconds: 0,
    }),
    hashActorId: (id) => id,
    logSecurityEvent: (entry) => state.events.push(entry),
    now: () => NOW,
    ...options.dependencyOverrides,
  };

  return {
    service: createFreeRequestService(dependencies),
    state,
  };
};

describe("createFreeRequestService.approveFreeRequest (US502)", () => {
  it("approves a pending request and decrements listing stock atomically", async () => {
    const { service, state } = createHarness();

    await expect(
      service.approveFreeRequest(SUPPLIER, REQUEST.id, "approve-1"),
    ).resolves.toEqual({
      id: REQUEST.id,
      listingId: LISTING.id,
      status: "approved",
      decidedAt: NOW.toISOString(),
    });

    expect(state.stockCalls).toEqual([
      {
        supplierUserId: SUPPLIER.userId,
        expectedVersion: 7,
        quantity: 3,
        remainingStock: 7,
      },
    ]);
    expect(state.approvedCalls).toEqual([NOW]);
    expect(state.historyCalls).toEqual([
      {
        actorType: "supplier",
        actorUserId: SUPPLIER.userId,
        toStatus: "approved",
        createdAt: NOW,
      },
    ]);
    expect(state.events.at(-1)?.event).toBe("free_request.approve.succeeded");
  });

  it("commits expiry and system history before returning EXPIRED", async () => {
    const expiredRequest = {
      ...REQUEST,
      expiresAt: new Date("2026-12-15T09:59:59.999Z"),
    };
    const { service, state } = createHarness({ request: expiredRequest });

    await expect(
      service.approveFreeRequest(SUPPLIER, REQUEST.id, "approve-expired"),
    ).rejects.toMatchObject({ code: "EXPIRED", httpStatus: 409 });

    expect(state.expiredCalls).toEqual([NOW]);
    expect(state.historyCalls).toEqual([
      {
        actorType: "system",
        actorUserId: null,
        toStatus: "expired",
        systemReason: "request_expired",
        createdAt: NOW,
      },
    ]);
    expect(state.stockCalls).toHaveLength(0);
  });

  it("rejects a non-supplier actor before opening the transaction", async () => {
    const { service, state } = createHarness();

    await expect(
      service.approveFreeRequest(
        { userId: "admin-1", role: "admin" },
        REQUEST.id,
        "approve-role",
      ),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    expect(state.unitOfWorkCalls).toBe(0);
  });

  it("rejects another supplier without changing stock", async () => {
    const { service, state } = createHarness();

    await expect(
      service.approveFreeRequest(
        { userId: "supplier-other", role: "pemasok" },
        REQUEST.id,
        "approve-owner",
      ),
    ).rejects.toMatchObject({ code: "NOT_FOUND", httpStatus: 404 });

    expect(state.stockCalls).toHaveLength(0);
    expect(state.approvedCalls).toHaveLength(0);
  });

  it("rejects a decided request and does not decrement stock", async () => {
    const { service, state } = createHarness({
      request: { ...REQUEST, status: "approved" },
    });

    await expect(
      service.approveFreeRequest(SUPPLIER, REQUEST.id, "approve-decided"),
    ).rejects.toMatchObject({ code: "ALREADY_DECIDED" });

    expect(state.stockCalls).toHaveLength(0);
  });

  it("rejects insufficient stock and a closed listing", async () => {
    const insufficient = createHarness({
      listing: { ...LISTING, stockQuantity: 2 },
    });
    await expect(
      insufficient.service.approveFreeRequest(
        SUPPLIER,
        REQUEST.id,
        "approve-stock",
      ),
    ).rejects.toMatchObject({ code: "STOCK_INSUFFICIENT" });
    expect(insufficient.state.stockCalls).toHaveLength(0);

    const closed = createHarness({
      listing: { ...LISTING, status: "closed" },
    });
    await expect(
      closed.service.approveFreeRequest(SUPPLIER, REQUEST.id, "approve-closed"),
    ).rejects.toMatchObject({ code: "INVALID_STATE_TRANSITION" });
    expect(closed.state.stockCalls).toHaveLength(0);
  });

  it("rolls back by failing closed when the conditional listing update fails", async () => {
    const { service, state } = createHarness({ failStockUpdate: true });

    await expect(
      service.approveFreeRequest(SUPPLIER, REQUEST.id, "approve-stock-race"),
    ).rejects.toMatchObject({ code: "INTERNAL_ERROR" });

    expect(state.approvedCalls).toHaveLength(0);
    expect(state.historyCalls).toHaveLength(0);
    expect(state.events.at(-1)?.event).toBe("free_request.approve.failed");
  });
});
