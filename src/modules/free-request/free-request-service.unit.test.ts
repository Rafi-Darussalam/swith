import { describe, expect, it } from "vitest";

import type { LockedFreeRequestListing } from "@/modules/listing";
import type { RequesterProfileForFreeRequest } from "@/modules/profile";

import { createFreeRequestService } from "./free-request-service";
import type {
  FreeRequestCreationUnitOfWork,
  FreeRequestServiceDependencies,
} from "./free-request-service";

const REQUESTER: { userId: string; role: "peminta" } = {
  userId: "requester-1",
  role: "peminta",
};

const NOW = new Date("2026-12-15T10:00:00.000Z");
const LISTING_ID = "0193d8b4-7c2a-7b10-9e4f-1a2b3c4d5e6f";

const VALID_INPUT = {
  listingId: LISTING_ID,
  quantity: 3,
  note: "  Mohon kabari  ",
};

const LISTING: LockedFreeRequestListing = {
  id: LISTING_ID,
  supplierUserId: "supplier-1",
  listingType: "free",
  status: "active",
  stockQuantity: 10,
  version: 1,
  title: "Sisa kain katun",
  unit: "kg",
};

const REQUESTER_PROFILE: RequesterProfileForFreeRequest = {
  id: "requester-profile-1",
  name: "UMKM Karya",
  requesterType: "umkm",
  regencyId: "3273",
  regencyName: "Kota Bandung",
  districtId: "327301",
  districtName: "Sukasari",
  whatsappNumber: "6281234567890",
};

const VERIFIED_SUPPLIER = {
  verificationStatus: "verified" as const,
  hasActiveSubmission: true,
};

const CREATED_OUTPUT = {
  id: "free-request-1",
  listingId: LISTING_ID,
  quantity: 3,
  note: "Mohon kabari",
  status: "pending" as const,
  expiresAt: "2026-12-29T10:00:00.000Z",
  createdAt: NOW.toISOString(),
};

interface HarnessState {
  rateLimitInputs: Parameters<
    FreeRequestServiceDependencies["checkRateLimit"]
  >[0][];
  listingIds: string[];
  supplierIds: string[];
  expiryCalls: Parameters<
    FreeRequestCreationUnitOfWork["expirePendingRequests"]
  >[0][];
  events: Parameters<FreeRequestServiceDependencies["logSecurityEvent"]>[0][];
  createCalls: Parameters<
    FreeRequestCreationUnitOfWork["createPendingRequest"]
  >[0][];
  operationOrder: string[];
  pendingForRequester: number;
  pendingForListing: number;
  pendingForPair: number;
  requesterProfile: RequesterProfileForFreeRequest | null;
  supplierVerification: {
    verificationStatus: "verified" | "pending" | "rejected" | "unsubmitted";
    hasActiveSubmission: boolean;
  } | null;
  latestCancellation: { cancelledAt: Date } | null;
  listing: LockedFreeRequestListing | null;
}

const createHarness = (
  options: {
    listing?: LockedFreeRequestListing | null;
    requesterProfile?: RequesterProfileForFreeRequest | null;
    supplierVerification?: HarnessState["supplierVerification"];
    pendingForRequester?: number;
    pendingForListing?: number;
    pendingForPair?: number;
    latestCancellation?: { cancelledAt: Date } | null;
    rateLimit?: {
      allowed: boolean;
      unavailable: boolean;
      retryAfterSeconds: number;
    };
    unitOfWorkOverrides?: Partial<FreeRequestCreationUnitOfWork>;
    dependencyOverrides?: Partial<FreeRequestServiceDependencies>;
  } = {},
) => {
  const state: HarnessState = {
    rateLimitInputs: [],
    listingIds: [],
    supplierIds: [],
    expiryCalls: [],
    events: [],
    createCalls: [],
    operationOrder: [],
    pendingForRequester: options.pendingForRequester ?? 0,
    pendingForListing: options.pendingForListing ?? 0,
    pendingForPair: options.pendingForPair ?? 0,
    requesterProfile:
      options.requesterProfile === undefined
        ? REQUESTER_PROFILE
        : options.requesterProfile,
    supplierVerification:
      options.supplierVerification === undefined
        ? VERIFIED_SUPPLIER
        : options.supplierVerification,
    latestCancellation: options.latestCancellation ?? null,
    listing: options.listing === undefined ? LISTING : options.listing,
  };

  const unitOfWork: FreeRequestCreationUnitOfWork = {
    listing: state.listing,
    loadRequesterProfile: async () => {
      state.operationOrder.push("requester-profile");
      return state.requesterProfile;
    },
    findSupplierVerification: async (supplierUserId) => {
      state.operationOrder.push("supplier-verification");
      state.supplierIds.push(supplierUserId);
      return state.supplierVerification;
    },
    expirePendingRequests: async (params) => {
      state.operationOrder.push("expire-pending");
      state.expiryCalls.push(params);
      return 0;
    },
    countPendingForPair: async () => {
      state.operationOrder.push("count-pair");
      return state.pendingForPair;
    },
    countPendingForRequester: async () => {
      state.operationOrder.push("count-requester");
      return state.pendingForRequester;
    },
    countPendingForListing: async () => {
      state.operationOrder.push("count-listing");
      return state.pendingForListing;
    },
    findLatestRequesterCancellation: async () => {
      state.operationOrder.push("find-cancellation");
      return state.latestCancellation;
    },
    createPendingRequest: async (params) => {
      state.operationOrder.push("create-request");
      state.createCalls.push(params);
      return CREATED_OUTPUT;
    },
    ...options.unitOfWorkOverrides,
  };

  const dependencies: FreeRequestServiceDependencies = {
    withCreationUnitOfWork: async (listingId, operation) => {
      state.listingIds.push(listingId);
      return await operation(unitOfWork);
    },
    withApprovalUnitOfWork: async () => {
      throw new Error("Approval UOW must not be used by creation");
    },
    checkRateLimit: async (input) => {
      state.rateLimitInputs.push(input);
      return (
        options.rateLimit ?? {
          allowed: true,
          unavailable: false,
          retryAfterSeconds: 0,
        }
      );
    },
    hashActorId: (actorId) => actorId,
    logSecurityEvent: (entry) => {
      state.events.push(entry);
    },
    now: () => NOW,
    ...options.dependencyOverrides,
  };

  return {
    service: createFreeRequestService(dependencies),
    state,
  };
};

describe("createFreeRequestService.createFreeRequest (US501)", () => {
  it("creates a pending request with database-derived snapshots and expiry", async () => {
    const { service, state } = createHarness();

    const result = await service.createFreeRequest(
      REQUESTER,
      VALID_INPUT,
      "request-1",
    );

    expect(result).toEqual(CREATED_OUTPUT);
    expect(state.listingIds).toEqual([LISTING_ID]);
    expect(state.rateLimitInputs[0]).toMatchObject({
      limit: 10,
      windowSeconds: 600,
      actorId: REQUESTER.userId,
      requestId: "request-1",
    });
    expect(state.rateLimitInputs[0]?.key).toContain(
      "free-request:create:user:",
    );
    expect(state.supplierIds).toEqual([LISTING.supplierUserId]);
    expect(state.createCalls[0]).toMatchObject({
      listing: LISTING,
      requesterUserId: REQUESTER.userId,
      requesterProfile: REQUESTER_PROFILE,
      quantity: 3,
      note: "Mohon kabari",
      createdAt: NOW,
      expiresAt: new Date("2026-12-29T10:00:00.000Z"),
    });
    expect(result).not.toHaveProperty("requesterWhatsappSnapshot");
    expect(result).not.toHaveProperty("supplierUserId");
    expect(state.events.at(-1)?.event).toBe("free_request.create.succeeded");
  });

  it("checks authorization before rate limiting or database work", async () => {
    const { service, state } = createHarness();

    await expect(
      service.createFreeRequest(
        { userId: "supplier-1", role: "pemasok" },
        VALID_INPUT,
        "request-2",
      ),
    ).rejects.toMatchObject({ code: "FORBIDDEN", httpStatus: 403 });

    await expect(
      service.createFreeRequest(
        { userId: "", role: "peminta" },
        VALID_INPUT,
        "request-3",
      ),
    ).rejects.toMatchObject({ code: "UNAUTHENTICATED", httpStatus: 401 });

    expect(state.rateLimitInputs).toHaveLength(0);
    expect(state.listingIds).toHaveLength(0);
  });

  it("rejects an incomplete requester profile", async () => {
    const { service, state } = createHarness({
      requesterProfile: {
        ...REQUESTER_PROFILE,
        whatsappNumber: "",
      },
    });

    await expect(
      service.createFreeRequest(REQUESTER, VALID_INPUT, "request-4"),
    ).rejects.toMatchObject({ code: "PROFILE_INCOMPLETE", httpStatus: 403 });

    expect(state.expiryCalls).toHaveLength(0);
    expect(state.createCalls).toHaveLength(0);
  });

  it("rejects a missing listing", async () => {
    const { service } = createHarness({ listing: null });

    await expect(
      service.createFreeRequest(REQUESTER, VALID_INPUT, "request-5"),
    ).rejects.toMatchObject({ code: "NOT_FOUND", httpStatus: 404 });
  });

  it.each([
    {
      label: "a paid listing",
      listing: { ...LISTING, listingType: "paid" as const },
      code: "INVALID_STATE_TRANSITION",
    },
    {
      label: "a closed listing",
      listing: { ...LISTING, status: "closed" as const },
      code: "INVALID_STATE_TRANSITION",
    },
    {
      label: "an out-of-stock listing",
      listing: { ...LISTING, status: "out_of_stock" as const },
      code: "INVALID_STATE_TRANSITION",
    },
    {
      label: "a listing with zero stock",
      listing: { ...LISTING, stockQuantity: 0 },
      code: "STOCK_INSUFFICIENT",
    },
    {
      label: "a listing with insufficient stock",
      listing: { ...LISTING, stockQuantity: 2 },
      code: "STOCK_INSUFFICIENT",
    },
  ])("rejects $label", async ({ listing, code }) => {
    const { service, state } = createHarness({ listing });

    await expect(
      service.createFreeRequest(REQUESTER, VALID_INPUT, "request-6"),
    ).rejects.toMatchObject({ code });

    expect(state.createCalls).toHaveLength(0);
  });

  it("rejects a listing owned by an unverified supplier", async () => {
    const { service, state } = createHarness({
      supplierVerification: {
        verificationStatus: "pending",
        hasActiveSubmission: false,
      },
    });

    await expect(
      service.createFreeRequest(REQUESTER, VALID_INPUT, "request-7"),
    ).rejects.toMatchObject({ code: "FORBIDDEN", httpStatus: 403 });

    expect(state.createCalls).toHaveLength(0);
  });

  it("runs expiry before counting pending requests and records its cutoff", async () => {
    const { service, state } = createHarness();

    await service.createFreeRequest(REQUESTER, VALID_INPUT, "request-8");

    expect(state.expiryCalls[0]).toEqual({
      requesterUserId: REQUESTER.userId,
      listingId: LISTING_ID,
      cutoff: new Date("2026-12-01T10:00:00.000Z"),
      expiredAt: NOW,
    });
    expect(state.operationOrder.indexOf("expire-pending")).toBeLessThan(
      state.operationOrder.indexOf("count-requester"),
    );
    expect(state.operationOrder.indexOf("expire-pending")).toBeLessThan(
      state.operationOrder.indexOf("count-listing"),
    );
  });

  it("rejects a pending request for the same requester/listing pair", async () => {
    const { service, state } = createHarness({ pendingForPair: 1 });

    await expect(
      service.createFreeRequest(REQUESTER, VALID_INPUT, "request-9"),
    ).rejects.toMatchObject({ code: "QUOTA_EXCEEDED", httpStatus: 409 });

    expect(state.createCalls).toHaveLength(0);
  });

  it("enforces the five-pending-requests-per-requester quota", async () => {
    const { service } = createHarness({ pendingForRequester: 5 });

    await expect(
      service.createFreeRequest(REQUESTER, VALID_INPUT, "request-10"),
    ).rejects.toMatchObject({ code: "QUOTA_EXCEEDED" });
  });

  it("keeps runtime expiry transitions eligible to commit when a quota blocks creation", async () => {
    const { service, state } = createHarness({
      pendingForRequester: 5,
    });

    await expect(
      service.createFreeRequest(REQUESTER, VALID_INPUT, "request-10a"),
    ).rejects.toMatchObject({ code: "QUOTA_EXCEEDED" });

    expect(state.expiryCalls).toHaveLength(1);
    expect(state.operationOrder.indexOf("expire-pending")).toBeLessThan(
      state.operationOrder.indexOf("count-requester"),
    );
  });

  it("enforces the twenty-pending-requests-per-listing quota", async () => {
    const { service } = createHarness({ pendingForListing: 20 });

    await expect(
      service.createFreeRequest(REQUESTER, VALID_INPUT, "request-11"),
    ).rejects.toMatchObject({ code: "QUOTA_EXCEEDED" });
  });

  it("rejects a retry during the ten-minute cancellation cooldown", async () => {
    const { service, state } = createHarness({
      latestCancellation: {
        cancelledAt: new Date(NOW.getTime() - 9 * 60 * 1000),
      },
    });

    await expect(
      service.createFreeRequest(REQUESTER, VALID_INPUT, "request-12"),
    ).rejects.toMatchObject({
      code: "COOLDOWN_ACTIVE",
      retryAfterSeconds: 60,
    });

    expect(state.createCalls).toHaveLength(0);
  });

  it("allows a retry once the cancellation cooldown has elapsed", async () => {
    const { service, state } = createHarness({
      latestCancellation: {
        cancelledAt: new Date(NOW.getTime() - 10 * 60 * 1000),
      },
    });

    await expect(
      service.createFreeRequest(REQUESTER, VALID_INPUT, "request-13"),
    ).resolves.toEqual(CREATED_OUTPUT);

    expect(state.createCalls).toHaveLength(1);
  });

  it("does not apply cooldown when no cancelled request exists", async () => {
    const { service } = createHarness({ latestCancellation: null });

    await expect(
      service.createFreeRequest(REQUESTER, VALID_INPUT, "request-14"),
    ).resolves.toEqual(CREATED_OUTPUT);
  });

  it("fails closed when the persistent rate-limit store is unavailable", async () => {
    const { service, state } = createHarness({
      rateLimit: {
        allowed: false,
        unavailable: true,
        retryAfterSeconds: 600,
      },
    });

    await expect(
      service.createFreeRequest(REQUESTER, VALID_INPUT, "request-15"),
    ).rejects.toMatchObject({
      code: "RATE_LIMITED",
      httpStatus: 429,
      retryAfterSeconds: 600,
    });

    expect(state.listingIds).toHaveLength(0);
  });

  it("returns retry information when the request rate limit is exceeded", async () => {
    const { service } = createHarness({
      rateLimit: {
        allowed: false,
        unavailable: false,
        retryAfterSeconds: 42,
      },
    });

    await expect(
      service.createFreeRequest(REQUESTER, VALID_INPUT, "request-16"),
    ).rejects.toMatchObject({
      code: "RATE_LIMITED",
      retryAfterSeconds: 42,
    });
  });

  it("fails closed when the rate-limit dependency throws", async () => {
    const { service, state } = createHarness({
      dependencyOverrides: {
        checkRateLimit: async () => {
          throw new Error("rate-limit storage unavailable");
        },
      },
    });

    await expect(
      service.createFreeRequest(REQUESTER, VALID_INPUT, "request-16a"),
    ).rejects.toMatchObject({
      code: "RATE_LIMITED",
      retryAfterSeconds: 600,
    });

    expect(state.listingIds).toHaveLength(0);
  });

  it("maps unique-index races into a quota error", async () => {
    const { service } = createHarness({
      unitOfWorkOverrides: {
        createPendingRequest: async () => {
          throw Object.assign(new Error("unique constraint"), {
            code: "P2002",
          });
        },
      },
    });

    await expect(
      service.createFreeRequest(REQUESTER, VALID_INPUT, "request-17"),
    ).rejects.toMatchObject({ code: "QUOTA_EXCEEDED" });
  });

  it("maps unexpected persistence errors without exposing internals", async () => {
    const { service } = createHarness({
      unitOfWorkOverrides: {
        countPendingForRequester: async () => {
          throw new Error("database password and SQL details");
        },
      },
    });

    await expect(
      service.createFreeRequest(REQUESTER, VALID_INPUT, "request-18"),
    ).rejects.toMatchObject({
      code: "INTERNAL_ERROR",
      safeMessage:
        "Permintaan barang gratis belum dapat dibuat. Silakan coba lagi.",
    });
  });

  it("validates the input before touching rate-limit or persistence dependencies", async () => {
    const { service, state } = createHarness();

    await expect(
      service.createFreeRequest(
        REQUESTER,
        { ...VALID_INPUT, quantity: 0 },
        "request-19",
      ),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });

    await expect(
      service.createFreeRequest(
        REQUESTER,
        { ...VALID_INPUT, listingId: "not-a-uuid" },
        "request-20",
      ),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });

    expect(state.rateLimitInputs).toHaveLength(0);
    expect(state.listingIds).toHaveLength(0);
  });
});
