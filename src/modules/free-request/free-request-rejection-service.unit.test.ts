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
    failRejectUpdate?: boolean;
  } = {},
) => {
  const state = {
    rejectionCalls: [] as Array<{
      rejectionReason: string | null;
      decidedAt: Date;
    }>,
    expirationCalls: [] as Date[],
    historyCalls: [] as unknown[],
    stockCalls: [] as unknown[],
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
      return true;
    },
    approvePendingRequest: async () => true,
    rejectPendingRequest: async (rejectionReason, decidedAt) => {
      state.rejectionCalls.push({ rejectionReason, decidedAt });
      return !(options.failRejectUpdate ?? false);
    },
    cancelApprovedRequest: async () => false,
    restoreListingStock: async () => false,
    expirePendingRequest: async (expiredAt) => {
      state.expirationCalls.push(expiredAt);
      return true;
    },
    cancelPendingRequest: async () => false,
    createStatusHistory: async (params) => {
      state.historyCalls.push(params);
    },
  };
  const dependencies: FreeRequestServiceDependencies = {
    withCreationUnitOfWork: async () => {
      throw new Error("Creation UOW must not be used by rejection");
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

describe("createFreeRequestService.rejectFreeRequest (US502 Stage 3)", () => {
  it("rejects without a reason and stores null", async () => {
    const { service, state } = createHarness();

    await expect(
      service.rejectFreeRequest(SUPPLIER, REQUEST.id, "reject-no-reason"),
    ).resolves.toEqual({
      id: REQUEST.id,
      listingId: LISTING.id,
      status: "rejected",
      decidedAt: NOW.toISOString(),
    });

    expect(state.rejectionCalls).toEqual([
      { rejectionReason: null, decidedAt: NOW },
    ]);
  });

  it("trims and stores a valid reason as literal text", async () => {
    const literalText = "<b>Perlu konfirmasi</b> https://example.test/info";
    const { service, state } = createHarness();

    await service.rejectFreeRequest(
      SUPPLIER,
      REQUEST.id,
      "reject-reason",
      "  " + literalText + "  ",
    );

    expect(state.rejectionCalls).toEqual([
      { rejectionReason: literalText, decidedAt: NOW },
    ]);
    expect(state.historyCalls).toEqual([
      {
        actorType: "supplier",
        actorUserId: SUPPLIER.userId,
        toStatus: "rejected",
        createdAt: NOW,
      },
    ]);
  });

  it("treats an empty or whitespace-only reason as no reason", async () => {
    for (const reason of ["", "   \n\t  "]) {
      const { service, state } = createHarness();

      await service.rejectFreeRequest(
        SUPPLIER,
        REQUEST.id,
        "reject-empty",
        reason,
      );

      expect(state.rejectionCalls).toEqual([
        { rejectionReason: null, decidedAt: NOW },
      ]);
    }
  });

  it("rejects a reason shorter than two characters after trimming", async () => {
    const { service, state } = createHarness();

    await expect(
      service.rejectFreeRequest(SUPPLIER, REQUEST.id, "reject-short", " A "),
    ).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
      httpStatus: 422,
    });

    expect(state.unitOfWorkCalls).toBe(0);
  });

  it("rejects a reason longer than 300 characters after trimming", async () => {
    const { service, state } = createHarness();

    await expect(
      service.rejectFreeRequest(
        SUPPLIER,
        REQUEST.id,
        "reject-long",
        "a".repeat(301),
      ),
    ).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
      httpStatus: 422,
    });

    expect(state.unitOfWorkCalls).toBe(0);
  });

  it("rejects a non-string reason", async () => {
    const { service, state } = createHarness();

    await expect(
      service.rejectFreeRequest(
        SUPPLIER,
        REQUEST.id,
        "reject-type",
        42 as unknown as string,
      ),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });

    expect(state.unitOfWorkCalls).toBe(0);
  });

  it("does not reject a request that is no longer pending", async () => {
    const { service, state } = createHarness({
      request: { ...REQUEST, status: "approved" },
    });

    await expect(
      service.rejectFreeRequest(SUPPLIER, REQUEST.id, "reject-decided"),
    ).rejects.toMatchObject({
      code: "ALREADY_DECIDED",
      httpStatus: 409,
    });

    expect(state.rejectionCalls).toHaveLength(0);
    expect(state.historyCalls).toHaveLength(0);
  });

  it("rejects a request owned by another supplier", async () => {
    const { service, state } = createHarness();

    await expect(
      service.rejectFreeRequest(
        { userId: "supplier-other", role: "pemasok" },
        REQUEST.id,
        "reject-owner",
      ),
    ).rejects.toMatchObject({ code: "NOT_FOUND", httpStatus: 404 });

    expect(state.rejectionCalls).toHaveLength(0);
    expect(state.historyCalls).toHaveLength(0);
  });

  it("rejects non-supplier actors before opening the transaction", async () => {
    const { service, state } = createHarness();

    await expect(
      service.rejectFreeRequest(
        { userId: "requester-1", role: "peminta" },
        REQUEST.id,
        "reject-role",
      ),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    expect(state.unitOfWorkCalls).toBe(0);
  });

  it("commits expiry and system history before returning EXPIRED", async () => {
    const { service, state } = createHarness({
      request: {
        ...REQUEST,
        expiresAt: new Date("2026-12-15T09:59:59.999Z"),
      },
    });

    await expect(
      service.rejectFreeRequest(SUPPLIER, REQUEST.id, "reject-expired"),
    ).rejects.toMatchObject({ code: "EXPIRED", httpStatus: 409 });

    expect(state.expirationCalls).toEqual([NOW]);
    expect(state.rejectionCalls).toHaveLength(0);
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

  it("writes one supplier history row and never mutates stock", async () => {
    const { service, state } = createHarness();

    await service.rejectFreeRequest(
      SUPPLIER,
      REQUEST.id,
      "reject-history-stock",
      "Tidak sesuai kebutuhan",
    );

    expect(state.historyCalls).toHaveLength(1);
    expect(state.historyCalls[0]).toEqual({
      actorType: "supplier",
      actorUserId: SUPPLIER.userId,
      toStatus: "rejected",
      createdAt: NOW,
    });
    expect(state.stockCalls).toHaveLength(0);
  });

  it("fails closed when the conditional rejection update fails", async () => {
    const { service, state } = createHarness({ failRejectUpdate: true });

    await expect(
      service.rejectFreeRequest(SUPPLIER, REQUEST.id, "reject-race"),
    ).rejects.toMatchObject({ code: "INTERNAL_ERROR", httpStatus: 500 });

    expect(state.historyCalls).toHaveLength(0);
    expect(state.stockCalls).toHaveLength(0);
    expect(state.events.at(-1)?.event).toBe("free_request.reject.failed");
  });
});
