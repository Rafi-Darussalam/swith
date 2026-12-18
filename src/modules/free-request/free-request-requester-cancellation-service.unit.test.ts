import { describe, expect, it } from "vitest";

import type { LockedFreeRequestListing } from "@/modules/listing";

import { createFreeRequestService } from "./free-request-service";
import type {
  FreeRequestApprovalUnitOfWork,
  FreeRequestServiceDependencies,
} from "./free-request-service";

const REQUESTER = { userId: "requester-1", role: "peminta" as const };
const NOW = new Date("2026-12-15T10:00:00.000Z");
const LISTING: LockedFreeRequestListing = {
  id: "0193d8b4-7c2a-7b10-9e4f-1a2b3c4d5e6f",
  supplierUserId: "supplier-1",
  listingType: "free",
  status: "active",
  stockQuantity: 8,
  version: 4,
  title: "Sisa kain",
  unit: "kg",
};
const REQUEST: NonNullable<FreeRequestApprovalUnitOfWork["freeRequest"]> = {
  id: "0193d8b4-7c2a-7b10-9e4f-1a2b3c4d5e70",
  listingId: LISTING.id,
  supplierUserId: LISTING.supplierUserId,
  requesterUserId: REQUESTER.userId,
  quantity: 2,
  status: "pending",
  expiresAt: new Date("2026-12-20T10:00:00.000Z"),
};

const createHarness = (
  options: {
    listing?: LockedFreeRequestListing | null;
    request?: FreeRequestApprovalUnitOfWork["freeRequest"];
    cancellationSucceeded?: boolean;
    expirySucceeded?: boolean;
    dependencyOverrides?: Partial<FreeRequestServiceDependencies>;
  } = {},
) => {
  const state = {
    cancelCalls: [] as Date[],
    expiryCalls: [] as Date[],
    historyCalls: [] as Array<
      Parameters<FreeRequestApprovalUnitOfWork["createStatusHistory"]>[0]
    >,
    stockCalls: [] as string[],
    events: [] as Parameters<
      FreeRequestServiceDependencies["logSecurityEvent"]
    >[0][],
    unitOfWorkCalls: 0,
  };

  const unitOfWork: FreeRequestApprovalUnitOfWork = {
    listing: options.listing === undefined ? LISTING : options.listing,
    freeRequest: options.request === undefined ? REQUEST : options.request,
    decrementListingStock: async () => {
      state.stockCalls.push("decrement");
      return true;
    },
    approvePendingRequest: async () => true,
    rejectPendingRequest: async () => true,
    cancelApprovedRequest: async () => true,
    restoreListingStock: async () => {
      state.stockCalls.push("restore");
      return true;
    },
    expirePendingRequest: async (expiredAt) => {
      state.expiryCalls.push(expiredAt);
      return options.expirySucceeded ?? true;
    },
    cancelPendingRequest: async (cancelledAt) => {
      state.cancelCalls.push(cancelledAt);
      return options.cancellationSucceeded ?? true;
    },
    createStatusHistory: async (params) => {
      state.historyCalls.push(params);
    },
  };

  const dependencies: FreeRequestServiceDependencies = {
    withCreationUnitOfWork: async () => {
      throw new Error(
        "Creation UOW must not be used by requester cancellation",
      );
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

describe("createFreeRequestService.cancelFreeRequest (US505)", () => {
  it("cancels an owned pending request and appends requester history", async () => {
    const { service, state } = createHarness();

    await expect(
      service.cancelFreeRequest(REQUESTER, REQUEST.id, "cancel-1"),
    ).resolves.toEqual({
      id: REQUEST.id,
      listingId: LISTING.id,
      status: "cancelled",
      cancelledAt: NOW.toISOString(),
    });

    expect(state.cancelCalls).toEqual([NOW]);
    expect(state.historyCalls).toEqual([
      {
        actorType: "requester",
        actorUserId: REQUESTER.userId,
        fromStatus: "pending",
        toStatus: "cancelled",
        createdAt: NOW,
      },
    ]);
    expect(state.stockCalls).toHaveLength(0);
    expect(state.events.at(-1)?.event).toBe("free_request.cancel.succeeded");
  });

  it("returns the same NOT_FOUND contract for a missing or another requester's request", async () => {
    const missing = createHarness({ listing: null, request: null });
    await expect(
      missing.service.cancelFreeRequest(
        REQUESTER,
        REQUEST.id,
        "cancel-missing",
      ),
    ).rejects.toMatchObject({ code: "NOT_FOUND", httpStatus: 404 });

    const otherOwner = createHarness({
      request: { ...REQUEST, requesterUserId: "requester-other" },
    });
    await expect(
      otherOwner.service.cancelFreeRequest(
        REQUESTER,
        REQUEST.id,
        "cancel-other-owner",
      ),
    ).rejects.toMatchObject({ code: "NOT_FOUND", httpStatus: 404 });

    expect(otherOwner.state.cancelCalls).toHaveLength(0);
    expect(otherOwner.state.historyCalls).toHaveLength(0);
  });

  it.each([
    "approved",
    "rejected",
    "cancelled",
    "cancelled_by_supplier",
  ] as const)("rejects an already decided %s request", async (status) => {
    const { service, state } = createHarness({
      request: { ...REQUEST, status },
    });

    await expect(
      service.cancelFreeRequest(REQUESTER, REQUEST.id, "cancel-decided"),
    ).rejects.toMatchObject({
      code: "ALREADY_DECIDED",
      httpStatus: 409,
      message: "Permintaan ini sudah diputuskan.",
    });

    expect(state.cancelCalls).toHaveLength(0);
    expect(state.historyCalls).toHaveLength(0);
  });

  it("returns EXPIRED when runtime reconciliation has already persisted expiry", async () => {
    const { service, state } = createHarness({
      request: { ...REQUEST, status: "expired" },
    });

    await expect(
      service.cancelFreeRequest(
        REQUESTER,
        REQUEST.id,
        "cancel-persisted-expired",
      ),
    ).rejects.toMatchObject({ code: "EXPIRED", httpStatus: 409 });

    expect(state.expiryCalls).toHaveLength(0);
    expect(state.cancelCalls).toHaveLength(0);
    expect(state.historyCalls).toHaveLength(0);
  });

  it("commits expiry history before returning the EXPIRED business error", async () => {
    const { service, state } = createHarness({
      request: {
        ...REQUEST,
        expiresAt: new Date("2026-12-15T09:59:59.999Z"),
      },
    });

    await expect(
      service.cancelFreeRequest(REQUESTER, REQUEST.id, "cancel-expired"),
    ).rejects.toMatchObject({ code: "EXPIRED", httpStatus: 409 });

    expect(state.expiryCalls).toEqual([NOW]);
    expect(state.cancelCalls).toHaveLength(0);
    expect(state.historyCalls).toEqual([
      {
        actorType: "system",
        actorUserId: null,
        fromStatus: "pending",
        toStatus: "expired",
        systemReason: "request_expired",
        createdAt: NOW,
      },
    ]);
    expect(state.stockCalls).toHaveLength(0);
  });

  it("does not append history when the conditional cancellation loses a race", async () => {
    const { service, state } = createHarness({ cancellationSucceeded: false });

    await expect(
      service.cancelFreeRequest(REQUESTER, REQUEST.id, "cancel-race"),
    ).rejects.toMatchObject({ code: "ALREADY_DECIDED" });

    expect(state.cancelCalls).toEqual([NOW]);
    expect(state.historyCalls).toHaveLength(0);
    expect(state.stockCalls).toHaveLength(0);
  });

  it("rejects non-requester and unauthenticated actors before opening the UOW", async () => {
    const { service, state } = createHarness();

    await expect(
      service.cancelFreeRequest(
        { userId: "supplier-1", role: "pemasok" },
        REQUEST.id,
        "cancel-role",
      ),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    await expect(
      service.cancelFreeRequest(
        { userId: " ", role: "peminta" },
        REQUEST.id,
        "cancel-anonymous",
      ),
    ).rejects.toMatchObject({ code: "UNAUTHENTICATED" });

    expect(state.unitOfWorkCalls).toBe(0);
  });

  it("fails closed when expiry persistence fails", async () => {
    const { service, state } = createHarness({
      request: {
        ...REQUEST,
        expiresAt: new Date("2026-12-15T09:59:59.999Z"),
      },
      expirySucceeded: false,
    });

    await expect(
      service.cancelFreeRequest(REQUESTER, REQUEST.id, "cancel-expiry-failure"),
    ).rejects.toMatchObject({ code: "INTERNAL_ERROR", httpStatus: 500 });

    expect(state.historyCalls).toHaveLength(0);
    expect(state.cancelCalls).toHaveLength(0);
  });

  it("fails closed when the actor role is allowed but the request ID is invalid", async () => {
    const { service, state } = createHarness();

    await expect(
      service.cancelFreeRequest(REQUESTER, "invalid", "cancel-invalid-id"),
    ).rejects.toMatchObject({ code: "NOT_FOUND", httpStatus: 404 });

    expect(state.unitOfWorkCalls).toBe(0);
  });
});
