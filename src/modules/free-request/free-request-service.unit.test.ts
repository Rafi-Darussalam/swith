import { describe, expect, it } from "vitest";

import { createRateLimiter } from "@/lib/rate-limit";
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

  it("checks authorization before rate limiting or database work and logs denials", async () => {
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
        { userId: "admin-1", role: "admin" },
        VALID_INPUT,
        "request-2b",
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
    expect(state.events).toEqual([
      expect.objectContaining({
        component: "free-request",
        actorId: "supplier-1",
        event: "free_request.create.forbidden_role",
        outcome: "denied",
        requestId: "request-2",
      }),
      expect.objectContaining({
        component: "free-request",
        actorId: "admin-1",
        event: "free_request.create.forbidden_role",
        outcome: "denied",
        requestId: "request-2b",
      }),
      expect.objectContaining({
        component: "free-request",
        actorId: "anonymous",
        event: "free_request.create.unauthenticated",
        outcome: "denied",
        requestId: "request-3",
      }),
    ]);
  });

  it("rejects an incomplete requester profile without leaking whatsapp details", async () => {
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
    expect(state.events).toContainEqual(
      expect.objectContaining({
        event: "free_request.create.profile_incomplete",
        outcome: "denied",
        requestId: "request-4",
      }),
    );
    expect(JSON.stringify(state.events)).not.toContain("whatsappNumber");
  });

  it("rejects a missing listing", async () => {
    const { service, state } = createHarness({ listing: null });

    await expect(
      service.createFreeRequest(REQUESTER, VALID_INPUT, "request-5"),
    ).rejects.toMatchObject({ code: "NOT_FOUND", httpStatus: 404 });

    expect(state.events).toContainEqual(
      expect.objectContaining({
        event: "free_request.create.listing_not_found",
        outcome: "denied",
        requestId: "request-5",
      }),
    );
  });

  it.each([
    {
      label: "a paid listing",
      listing: { ...LISTING, listingType: "paid" as const },
      code: "INVALID_STATE_TRANSITION",
      httpStatus: 409,
      event: "free_request.create.listing_not_free",
    },
    {
      label: "a closed listing",
      listing: { ...LISTING, status: "closed" as const },
      code: "INVALID_STATE_TRANSITION",
      httpStatus: 409,
      event: "free_request.create.listing_closed",
    },
    {
      label: "an out-of-stock listing",
      listing: { ...LISTING, status: "out_of_stock" as const },
      code: "INVALID_STATE_TRANSITION",
      httpStatus: 409,
      event: "free_request.create.listing_out_of_stock",
    },
    {
      label: "a listing with zero stock",
      listing: { ...LISTING, stockQuantity: 0 },
      code: "STOCK_INSUFFICIENT",
      httpStatus: 409,
      event: "free_request.create.stock_insufficient",
    },
    {
      label: "a listing with insufficient stock",
      listing: { ...LISTING, stockQuantity: 2 },
      code: "STOCK_INSUFFICIENT",
      httpStatus: 409,
      event: "free_request.create.stock_insufficient",
    },
  ])(
    "rejects $label and logs a denied event",
    async ({ listing, code, httpStatus, event }) => {
      const { service, state } = createHarness({ listing });

      await expect(
        service.createFreeRequest(REQUESTER, VALID_INPUT, "request-6"),
      ).rejects.toMatchObject({ code, httpStatus });

      expect(state.createCalls).toHaveLength(0);
      expect(state.events).toContainEqual(
        expect.objectContaining({
          event,
          outcome: "denied",
          requestId: "request-6",
        }),
      );
    },
  );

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
    expect(state.events).toContainEqual(
      expect.objectContaining({
        event: "free_request.create.supplier_unverified",
        outcome: "denied",
        requestId: "request-7",
      }),
    );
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
    ).rejects.toMatchObject({ code: "QUOTA_EXCEEDED", httpStatus: 422 });

    expect(state.createCalls).toHaveLength(0);
    expect(state.events).toContainEqual(
      expect.objectContaining({
        event: "free_request.create.duplicate_pending_pair",
        outcome: "denied",
        requestId: "request-9",
      }),
    );
  });

  it("enforces the five-pending-requests-per-requester quota", async () => {
    const { service, state } = createHarness({ pendingForRequester: 5 });

    await expect(
      service.createFreeRequest(REQUESTER, VALID_INPUT, "request-10"),
    ).rejects.toMatchObject({ code: "QUOTA_EXCEEDED", httpStatus: 422 });

    expect(state.events).toContainEqual(
      expect.objectContaining({
        event: "free_request.create.requester_quota_exceeded",
        outcome: "denied",
        requestId: "request-10",
      }),
    );
  });

  it("keeps runtime expiry transitions eligible to commit when a quota blocks creation", async () => {
    const { service, state } = createHarness({
      pendingForRequester: 5,
    });

    await expect(
      service.createFreeRequest(REQUESTER, VALID_INPUT, "request-10a"),
    ).rejects.toMatchObject({ code: "QUOTA_EXCEEDED", httpStatus: 422 });

    expect(state.expiryCalls).toHaveLength(1);
    expect(state.operationOrder.indexOf("expire-pending")).toBeLessThan(
      state.operationOrder.indexOf("count-requester"),
    );
  });

  it("enforces the twenty-pending-requests-per-listing quota", async () => {
    const { service, state } = createHarness({ pendingForListing: 20 });

    await expect(
      service.createFreeRequest(REQUESTER, VALID_INPUT, "request-11"),
    ).rejects.toMatchObject({ code: "QUOTA_EXCEEDED", httpStatus: 422 });

    expect(state.events).toContainEqual(
      expect.objectContaining({
        event: "free_request.create.listing_quota_exceeded",
        outcome: "denied",
        requestId: "request-11",
      }),
    );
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
      httpStatus: 429,
      retryAfterSeconds: 60,
    });

    expect(state.createCalls).toHaveLength(0);
    expect(state.events).toContainEqual(
      expect.objectContaining({
        event: "free_request.create.cooldown_active",
        outcome: "denied",
        requestId: "request-12",
      }),
    );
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

  it("returns retry information and avoids duplicate logs when rate limiter logs exceeded", async () => {
    const events: Parameters<
      FreeRequestServiceDependencies["logSecurityEvent"]
    >[0][] = [];

    const rateLimiter = createRateLimiter({
      store: {
        upsertBucket: () => ({
          hit_count: 11,
          window_ends_at: new Date(NOW.getTime() + 42 * 1000),
        }),
      },
      logSecurityEvent: (entry) => {
        events.push(entry);
      },
      now: () => NOW.getTime(),
    });

    const { service } = createHarness({
      dependencyOverrides: {
        checkRateLimit: rateLimiter.checkRateLimit,
        logSecurityEvent: (entry) => {
          events.push(entry);
        },
      },
    });

    await expect(
      service.createFreeRequest(REQUESTER, VALID_INPUT, "request-16"),
    ).rejects.toMatchObject({
      code: "RATE_LIMITED",
      httpStatus: 429,
      retryAfterSeconds: 42,
    });

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      component: "rate-limit",
      event: "rate_limit.exceeded",
      outcome: "denied",
      requestId: "request-16",
    });
  });

  it("avoids duplicate error logs when rate-limit storage fails inside createRateLimiter", async () => {
    const events: Parameters<
      FreeRequestServiceDependencies["logSecurityEvent"]
    >[0][] = [];

    const rateLimiter = createRateLimiter({
      store: {
        upsertBucket: () => {
          throw new Error("PostgreSQL connection refused");
        },
      },
      logSecurityEvent: (entry) => {
        events.push(entry);
      },
      now: () => NOW.getTime(),
    });

    const { service } = createHarness({
      dependencyOverrides: {
        checkRateLimit: rateLimiter.checkRateLimit,
        logSecurityEvent: (entry) => {
          events.push(entry);
        },
      },
    });

    await expect(
      service.createFreeRequest(REQUESTER, VALID_INPUT, "request-16b"),
    ).rejects.toMatchObject({
      code: "RATE_LIMITED",
      httpStatus: 429,
      retryAfterSeconds: 600,
    });

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      component: "rate-limit",
      event: "rate_limit.check_failed",
      outcome: "error",
      requestId: "request-16b",
    });
    expect(JSON.stringify(events)).not.toContain("connection refused");
  });

  it("fails closed and logs an error event when the rate-limit dependency throws", async () => {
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
      httpStatus: 429,
      retryAfterSeconds: 600,
    });

    expect(state.listingIds).toHaveLength(0);
    expect(state.events).toEqual([
      expect.objectContaining({
        component: "free-request",
        event: "free_request.create.rate_limit_check_failed",
        outcome: "error",
        requestId: "request-16a",
      }),
    ]);
  });

  it("maps the target pending-pair unique index race into QUOTA_EXCEEDED (422)", async () => {
    const { service: prismaAdapterService, state: prismaState } = createHarness(
      {
        unitOfWorkOverrides: {
          createPendingRequest: async () => {
            throw Object.assign(new Error("unique constraint"), {
              code: "P2002",
              meta: {
                table: "free_requests",
                driverAdapterError: {
                  cause: {
                    kind: "UniqueConstraintViolation",
                    constraint: {
                      index: "uq_free_req_one_pending_per_requester_listing",
                    },
                  },
                },
              },
            });
          },
        },
      },
    );

    await expect(
      prismaAdapterService.createFreeRequest(
        REQUESTER,
        VALID_INPUT,
        "request-17",
      ),
    ).rejects.toMatchObject({ code: "QUOTA_EXCEEDED", httpStatus: 422 });

    expect(prismaState.events).toContainEqual(
      expect.objectContaining({
        event: "free_request.create.duplicate_pending_pair",
        outcome: "denied",
        requestId: "request-17",
      }),
    );

    const { service: pgErrorService } = createHarness({
      unitOfWorkOverrides: {
        createPendingRequest: async () => {
          throw Object.assign(new Error("duplicate key"), {
            code: "23505",
            constraint: "uq_free_req_one_pending_per_requester_listing",
          });
        },
      },
    });

    await expect(
      pgErrorService.createFreeRequest(REQUESTER, VALID_INPUT, "request-17b"),
    ).rejects.toMatchObject({ code: "QUOTA_EXCEEDED", httpStatus: 422 });
  });

  it.each([
    {
      label: "another unique constraint on P2002",
      error: Object.assign(new Error("unique constraint"), {
        code: "P2002",
        meta: {
          table: "notifications",
          driverAdapterError: {
            cause: {
              kind: "UniqueConstraintViolation",
              constraint: {
                index: "uq_notif_unread_free_req_per_listing",
              },
            },
          },
        },
      }),
    },
    {
      label: "P2002 without metadata",
      error: Object.assign(new Error("unique constraint"), {
        code: "P2002",
      }),
    },
    {
      label: "PostgreSQL 23505 for another constraint",
      error: Object.assign(new Error("duplicate key"), {
        code: "23505",
        constraint: "notifications_dedup_key_key",
      }),
    },
  ])("does not classify $label as QUOTA_EXCEEDED", async ({ error }) => {
    const { service, state } = createHarness({
      unitOfWorkOverrides: {
        createPendingRequest: async () => {
          throw error;
        },
      },
    });

    await expect(
      service.createFreeRequest(REQUESTER, VALID_INPUT, "request-17c"),
    ).rejects.toMatchObject({
      code: "INTERNAL_ERROR",
      httpStatus: 500,
    });

    expect(state.events).toContainEqual(
      expect.objectContaining({
        event: "free_request.create.failed",
        outcome: "error",
        requestId: "request-17c",
      }),
    );
  });

  it("maps unexpected persistence errors without exposing SQL, passwords, or DB details", async () => {
    const { service, state } = createHarness({
      unitOfWorkOverrides: {
        countPendingForRequester: async () => {
          throw new Error(
            "SELECT * FROM free_requests password=secret_db_pass",
          );
        },
      },
    });

    await expect(
      service.createFreeRequest(REQUESTER, VALID_INPUT, "request-18"),
    ).rejects.toMatchObject({
      code: "INTERNAL_ERROR",
      httpStatus: 500,
      safeMessage:
        "Permintaan barang gratis belum dapat dibuat. Silakan coba lagi.",
    });

    expect(state.events).toContainEqual(
      expect.objectContaining({
        event: "free_request.create.failed",
        outcome: "error",
        requestId: "request-18",
      }),
    );
    expect(JSON.stringify(state.events)).not.toContain("secret_db_pass");
    expect(JSON.stringify(state.events)).not.toContain("SELECT *");
  });

  it("validates the input before touching rate-limit or persistence dependencies and omits raw note from logs", async () => {
    const { service, state } = createHarness();

    await expect(
      service.createFreeRequest(
        REQUESTER,
        { ...VALID_INPUT, quantity: 0, note: "rahasia-catatan-sensitif" },
        "request-19",
      ),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR", httpStatus: 400 });

    await expect(
      service.createFreeRequest(
        REQUESTER,
        { ...VALID_INPUT, listingId: "not-a-uuid" },
        "request-20",
      ),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR", httpStatus: 400 });

    await expect(
      service.createFreeRequest(
        REQUESTER,
        { ...VALID_INPUT, quantity: 1_000_001 },
        "request-21",
      ),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR", httpStatus: 400 });

    await expect(
      service.createFreeRequest(
        REQUESTER,
        { ...VALID_INPUT, note: "A" },
        "request-22",
      ),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR", httpStatus: 400 });

    await expect(
      service.createFreeRequest(
        REQUESTER,
        { ...VALID_INPUT, note: "A".repeat(301) },
        "request-23",
      ),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR", httpStatus: 400 });

    expect(state.rateLimitInputs).toHaveLength(0);
    expect(state.listingIds).toHaveLength(0);
    expect(state.events).toHaveLength(5);
    expect(state.events[0]).toMatchObject({
      event: "free_request.create.validation_failed",
      outcome: "denied",
      requestId: "request-19",
    });
    expect(JSON.stringify(state.events)).not.toContain(
      "rahasia-catatan-sensitif",
    );
  });

  it("normalizes whitespace-only notes to null", async () => {
    const { service, state } = createHarness();

    await service.createFreeRequest(
      REQUESTER,
      { ...VALID_INPUT, note: "   " },
      "request-24",
    );

    expect(state.createCalls[0]?.note).toBeNull();
  });
});
