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
  stockQuantity: 7,
  version: 8,
  title: "Sisa kain",
  unit: "kg",
};
const REQUEST: FreeRequestApprovalUnitOfWork["freeRequest"] = {
  id: "0193d8b4-7c2a-7b10-9e4f-1a2b3c4d5e70",
  listingId: LISTING.id,
  supplierUserId: SUPPLIER.userId,
  requesterUserId: "requester-1",
  quantity: 3,
  status: "approved",
  expiresAt: new Date("2026-12-20T10:00:00.000Z"),
};

const createHarness = (
  options: {
    listing?: LockedFreeRequestListing | null;
    request?: FreeRequestApprovalUnitOfWork["freeRequest"];
    cancelUpdateSucceeded?: boolean;
    restoreUpdateSucceeded?: boolean;
    dependencyOverrides?: Partial<FreeRequestServiceDependencies>;
  } = {},
) => {
  const state = {
    cancellationCalls: [] as Date[],
    restorationCalls: [] as Array<{
      supplierUserId: string;
      expectedVersion: number;
      quantity: number;
      currentStatus: LockedFreeRequestListing["status"];
    }>,
    historyCalls: [] as unknown[],
    events: [] as Parameters<
      FreeRequestServiceDependencies["logSecurityEvent"]
    >[0][],
    unitOfWorkCalls: 0,
  };
  const unitOfWork: FreeRequestApprovalUnitOfWork = {
    listing: options.listing === undefined ? LISTING : options.listing,
    freeRequest: options.request === undefined ? REQUEST : options.request,
    decrementListingStock: async () => false,
    approvePendingRequest: async () => false,
    rejectPendingRequest: async () => false,
    cancelApprovedRequest: async (cancelledAt) => {
      state.cancellationCalls.push(cancelledAt);
      return options.cancelUpdateSucceeded ?? true;
    },
    restoreListingStock: async (params) => {
      state.restorationCalls.push(params);
      return options.restoreUpdateSucceeded ?? true;
    },
    expirePendingRequest: async () => false,
    cancelPendingRequest: async () => false,
    createStatusHistory: async (params) => {
      state.historyCalls.push(params);
    },
  };
  const dependencies: FreeRequestServiceDependencies = {
    withCreationUnitOfWork: async () => {
      throw new Error("Creation UOW must not be used by approval cancellation");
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

describe("createFreeRequestService.cancelFreeRequestApproval (US502 Stage 4)", () => {
  it("cancels an approval and restores the persisted request quantity", async () => {
    const { service, state } = createHarness();

    await expect(
      service.cancelFreeRequestApproval(SUPPLIER, REQUEST.id, "cancel-1"),
    ).resolves.toEqual({
      id: REQUEST.id,
      listingId: LISTING.id,
      status: "cancelled_by_supplier",
      cancelledAt: NOW.toISOString(),
    });

    expect(state.cancellationCalls).toEqual([NOW]);
    expect(state.restorationCalls).toEqual([
      {
        supplierUserId: SUPPLIER.userId,
        expectedVersion: LISTING.version,
        quantity: REQUEST.quantity,
        currentStatus: "active",
      },
    ]);
    expect(state.historyCalls).toEqual([
      {
        actorType: "supplier",
        actorUserId: SUPPLIER.userId,
        fromStatus: "approved",
        toStatus: "cancelled_by_supplier",
        createdAt: NOW,
      },
    ]);
    expect(state.events.at(-1)?.event).toBe(
      "free_request.approval_cancel.succeeded",
    );
  });

  it.each([
    { status: "active" as const, expectedStatus: "active" as const },
    {
      status: "out_of_stock" as const,
      expectedStatus: "out_of_stock" as const,
    },
    { status: "closed" as const, expectedStatus: "closed" as const },
  ])(
    "passes the current $status listing state to the restoration operation",
    async ({ status }) => {
      const { service, state } = createHarness({
        listing: { ...LISTING, status },
      });

      await service.cancelFreeRequestApproval(
        SUPPLIER,
        REQUEST.id,
        "cancel-listing-state",
      );

      expect(state.restorationCalls[0]).toMatchObject({
        expectedVersion: LISTING.version,
        quantity: REQUEST.quantity,
        currentStatus: status,
      });
    },
  );

  it.each([
    "pending",
    "rejected",
    "cancelled",
    "expired",
    "cancelled_by_supplier",
  ] as const)("rejects a request with status %s", async (status) => {
    const { service, state } = createHarness({
      request: { ...REQUEST, status },
    });

    await expect(
      service.cancelFreeRequestApproval(SUPPLIER, REQUEST.id, "cancel-invalid"),
    ).rejects.toMatchObject({
      code: "ALREADY_DECIDED",
      httpStatus: 409,
    });

    expect(state.cancellationCalls).toHaveLength(0);
    expect(state.restorationCalls).toHaveLength(0);
    expect(state.historyCalls).toHaveLength(0);
  });

  it("rejects a request belonging to another supplier", async () => {
    const { service, state } = createHarness();

    await expect(
      service.cancelFreeRequestApproval(
        { userId: "supplier-other", role: "pemasok" },
        REQUEST.id,
        "cancel-owner",
      ),
    ).rejects.toMatchObject({ code: "NOT_FOUND", httpStatus: 404 });

    expect(state.cancellationCalls).toHaveLength(0);
    expect(state.restorationCalls).toHaveLength(0);
    expect(state.historyCalls).toHaveLength(0);
  });

  it("rejects a non-supplier actor before opening the transaction", async () => {
    const { service, state } = createHarness();

    await expect(
      service.cancelFreeRequestApproval(
        { userId: "requester-1", role: "peminta" },
        REQUEST.id,
        "cancel-role",
      ),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    expect(state.unitOfWorkCalls).toBe(0);
  });

  it("rejects an unauthenticated actor before opening the transaction", async () => {
    const { service, state } = createHarness();

    await expect(
      service.cancelFreeRequestApproval(
        { userId: " ", role: "pemasok" },
        REQUEST.id,
        "cancel-unauthenticated",
      ),
    ).rejects.toMatchObject({ code: "UNAUTHENTICATED" });

    expect(state.unitOfWorkCalls).toBe(0);
  });

  it("does not restore stock when the conditional approved transition fails", async () => {
    const { service, state } = createHarness({
      cancelUpdateSucceeded: false,
    });

    await expect(
      service.cancelFreeRequestApproval(SUPPLIER, REQUEST.id, "cancel-race"),
    ).rejects.toMatchObject({
      code: "ALREADY_DECIDED",
      httpStatus: 409,
    });

    expect(state.cancellationCalls).toEqual([NOW]);
    expect(state.restorationCalls).toHaveLength(0);
    expect(state.historyCalls).toHaveLength(0);
  });

  it("fails closed without history when stock restoration fails", async () => {
    const { service, state } = createHarness({
      restoreUpdateSucceeded: false,
    });

    await expect(
      service.cancelFreeRequestApproval(
        SUPPLIER,
        REQUEST.id,
        "cancel-restore-failure",
      ),
    ).rejects.toMatchObject({
      code: "INTERNAL_ERROR",
      httpStatus: 500,
    });

    expect(state.cancellationCalls).toEqual([NOW]);
    expect(state.restorationCalls).toHaveLength(1);
    expect(state.historyCalls).toHaveLength(0);
    expect(state.events.at(-1)?.event).toBe(
      "free_request.approval_cancel.failed",
    );
  });

  it("rejects a repeated cancellation without calling either mutation", async () => {
    const { service, state } = createHarness({
      request: { ...REQUEST, status: "cancelled_by_supplier" },
    });

    await expect(
      service.cancelFreeRequestApproval(SUPPLIER, REQUEST.id, "cancel-double"),
    ).rejects.toMatchObject({ code: "ALREADY_DECIDED" });

    expect(state.cancellationCalls).toHaveLength(0);
    expect(state.restorationCalls).toHaveLength(0);
    expect(state.historyCalls).toHaveLength(0);
  });

  it("hides missing requests", async () => {
    const { service, state } = createHarness({
      listing: null,
      request: null,
    });

    await expect(
      service.cancelFreeRequestApproval(SUPPLIER, REQUEST.id, "cancel-missing"),
    ).rejects.toMatchObject({ code: "NOT_FOUND", httpStatus: 404 });

    expect(state.restorationCalls).toHaveLength(0);
  });
});
