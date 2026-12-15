import { describe, expect, it } from "vitest";

import { DomainError } from "@/lib/errors";
import type { SecurityLogEntry } from "@/lib/logger";
import type {
  CreateListingInput,
  UpdateListingInput,
} from "@/shared/schemas/listing";

import {
  assertListingAcceptsTransactions,
  createListingService,
} from "./listing-service";
import type {
  ListingActor,
  ListingServiceDependencies,
  SupplierListingDetail,
  SupplierListingItem,
} from "./listing-service";

const SUPPLIER_ACTOR: ListingActor = {
  userId: "supplier-1",
  role: "pemasok",
};

const SAMPLE_LISTING_ID = "0193d8b4-7c2a-7b10-9e4f-1a2b3c4d5e6f";

const SAMPLE_LISTING_ITEM: SupplierListingItem = {
  id: SAMPLE_LISTING_ID,
  category: "bahan_sisa_produksi",
  listingType: "paid",
  title: "Kain Perca Katun Combed 30s",
  description:
    "Sisa potongan kain katun bersih dan layak pakai untuk kerajinan.",
  stockQuantity: 20,
  unit: "kg",
  pricePerUnit: 15_000,
  regencyId: "kota-bandung",
  regencyName: "Kota Bandung",
  districtId: "cicendo",
  districtName: "Cicendo",
  foodUsage: null,
  foodExpiresAt: null,
  foodStorageCondition: null,
  foodPackagingCondition: null,
  foodHalalStatus: null,
  foodPickupWindow: null,
  foodSafetyConfirmedAt: null,
  status: "active",
  version: 1,
  thumbnailUrl:
    "/local-storage/public-listings/listings/0193d910-1234-7000-8000-abcdef123456.jpg",
  closedAt: null,
  createdAt: "2026-12-13T00:00:00.000Z",
  updatedAt: "2026-12-13T00:00:00.000Z",
};

const SAMPLE_LISTING_DETAIL: SupplierListingDetail = {
  ...SAMPLE_LISTING_ITEM,
  hasActiveTransactions: false,
  photos: [
    {
      id: "photo-1",
      storageKey: "listings/0193d910-1234-7000-8000-abcdef123456.jpg",
      mimeType: "image/jpeg",
      sizeBytes: 320_000,
      sortOrder: 1,
      publicUrl:
        "/local-storage/public-listings/listings/0193d910-1234-7000-8000-abcdef123456.jpg",
    },
  ],
};

const VALID_INPUT: CreateListingInput = {
  category: "bahan_sisa_produksi",
  listingType: "paid",
  title: "Kain Perca Katun Combed 30s",
  description:
    "Sisa potongan kain katun bersih dan layak pakai untuk kerajinan.",
  stockQuantity: 20,
  unit: "kg",
  pricePerUnit: 15_000,
  regencyId: "kota-bandung",
  districtId: "cicendo",
  photos: [
    {
      storageKey: "listings/0193d910-1234-7000-8000-abcdef123456.jpg",
      mimeType: "image/jpeg",
      sizeBytes: 320_000,
    },
  ],
};

interface TestDepsState {
  insertCalls: Parameters<ListingServiceDependencies["insertListing"]>[0][];
  findListingsCalls: string[];
  updateCalls: Parameters<
    ListingServiceDependencies["updateListingWithOptimisticLock"]
  >[0][];
  securityEvents: SecurityLogEntry[];
}

const createDeps = (overrides: Partial<ListingServiceDependencies> = {}) => {
  const state: TestDepsState = {
    insertCalls: [],
    findListingsCalls: [],
    updateCalls: [],
    securityEvents: [],
  };

  const deps: ListingServiceDependencies = {
    findSupplierVerification: async () =>
      await Promise.resolve({
        verificationStatus: "verified" as const,
        hasActiveSubmission: true,
      }),
    isValidRegion: async () => await Promise.resolve(true),
    insertListing: async (params) => {
      state.insertCalls.push(params);

      return await Promise.resolve({
        id: "listing-1",
        category: params.category,
        listingType: params.listingType,
        title: params.title,
        description: params.description,
        stockQuantity: params.stockQuantity,
        unit: params.unit,
        pricePerUnit: params.pricePerUnit,
        regencyId: params.regencyId,
        districtId: params.districtId,
        foodUsage: params.foodUsage,
        foodExpiresAt:
          params.foodExpiresAt === null
            ? null
            : params.foodExpiresAt.toISOString(),
        foodStorageCondition: params.foodStorageCondition,
        foodPackagingCondition: params.foodPackagingCondition,
        foodHalalStatus: params.foodHalalStatus,
        foodPickupWindow: params.foodPickupWindow,
        foodSafetyConfirmedAt:
          params.foodSafetyConfirmedAt === null
            ? null
            : params.foodSafetyConfirmedAt.toISOString(),
        status: "active" as const,
        version: 1,
        createdAt: "2026-12-13T00:00:00.000Z",
        photos: params.photos.map((photo, index) => ({
          id: `photo-${index + 1}`,
          storageKey: photo.storageKey,
          mimeType: photo.mimeType,
          sizeBytes: photo.sizeBytes,
          sortOrder: index + 1,
        })),
      });
    },
    findListingsBySupplier: async (supplierUserId) => {
      state.findListingsCalls.push(supplierUserId);

      return await Promise.resolve([SAMPLE_LISTING_ITEM]);
    },
    findListingByIdForOwnership: async () =>
      await Promise.resolve({
        supplierUserId: SUPPLIER_ACTOR.userId,
        listing: SAMPLE_LISTING_DETAIL,
      }),
    updateListingWithOptimisticLock: async (params) => {
      state.updateCalls.push(params);

      return await Promise.resolve({
        status: "updated" as const,
        listing: {
          ...SAMPLE_LISTING_DETAIL,
          category: params.category,
          listingType: params.listingType,
          title: params.title,
          description: params.description,
          stockQuantity: params.stockQuantity,
          unit: params.unit,
          pricePerUnit: params.pricePerUnit,
          status: params.nextStatus,
          version: params.expectedVersion + 1,
        },
      });
    },
    closeListingAtomically: async ({ listingId }) =>
      await Promise.resolve({
        id: listingId,
        status: "closed" as const,
        closedAt: "2026-12-13T12:00:00.000Z",
        rejectedFreeRequestCount: 0,
      }),
    closeExpiredFoodListingsAtomically: async () =>
      await Promise.resolve({
        closedListingIds: [],
        closedCount: 0,
        rejectedFreeRequestCount: 0,
      }),
    logSecurityEvent: (entry) => {
      state.securityEvents.push(entry);
    },
    ...overrides,
  };

  return { deps, state };
};

describe("createListingService", () => {
  it("creates an active paid listing for a verified supplier", async () => {
    const { deps, state } = createDeps();
    const service = createListingService(deps);

    const created = await service.createListing(SUPPLIER_ACTOR, VALID_INPUT);

    expect(created.status).toBe("active");
    expect(created.pricePerUnit).toBe(15_000);
    expect(state.insertCalls).toHaveLength(1);
    expect(state.insertCalls[0]).toMatchObject({
      supplierUserId: SUPPLIER_ACTOR.userId,
      pricePerUnit: 15_000,
    });
  });

  it("creates an active free listing with null pricePerUnit", async () => {
    const { deps } = createDeps();
    const service = createListingService(deps);

    const created = await service.createListing(SUPPLIER_ACTOR, {
      ...VALID_INPUT,
      listingType: "free",
      pricePerUnit: null,
    });

    expect(created.listingType).toBe("free");
    expect(created.pricePerUnit).toBeNull();
  });

  it("rejects non-supplier roles (SR-060)", async () => {
    const { deps, state } = createDeps();
    const service = createListingService(deps);

    await expect(
      service.createListing(
        { userId: "requester-1", role: "peminta" },
        VALID_INPUT,
      ),
    ).rejects.toThrow(DomainError);

    expect(state.insertCalls).toHaveLength(0);
  });

  it.each(["unsubmitted", "pending", "rejected"] as const)(
    "rejects unverified suppliers with status %s (SR-060)",
    async (status) => {
      const { deps, state } = createDeps({
        findSupplierVerification: async () =>
          await Promise.resolve({
            verificationStatus: status,
            hasActiveSubmission: false,
          }),
      });

      const service = createListingService(deps);

      await expect(
        service.createListing(SUPPLIER_ACTOR, VALID_INPUT),
      ).rejects.toMatchObject({
        code: "SUPPLIER_UNVERIFIED",
        httpStatus: 403,
      });

      expect(state.insertCalls).toHaveLength(0);
    },
  );

  it("rejects invalid regency/district combinations", async () => {
    const { deps, state } = createDeps({
      isValidRegion: async () => await Promise.resolve(false),
    });

    const service = createListingService(deps);

    await expect(
      service.createListing(SUPPLIER_ACTOR, VALID_INPUT),
    ).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
      httpStatus: 400,
    });

    expect(state.insertCalls).toHaveLength(0);
  });

  it("rejects duplicate photo storage keys", async () => {
    const { deps, state } = createDeps();
    const service = createListingService(deps);

    await expect(
      service.createListing(SUPPLIER_ACTOR, {
        ...VALID_INPUT,
        photos: [VALID_INPUT.photos[0], VALID_INPUT.photos[0]],
      }),
    ).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
      httpStatus: 400,
    });

    expect(state.insertCalls).toHaveLength(0);
  });

  it("lists only listings owned by the authenticated verified supplier", async () => {
    const { deps, state } = createDeps();
    const service = createListingService(deps);

    const listings = await service.listSupplierListings(SUPPLIER_ACTOR);

    expect(listings).toHaveLength(1);
    expect(listings[0]?.id).toBe(SAMPLE_LISTING_ID);
    expect(state.findListingsCalls).toEqual([SUPPLIER_ACTOR.userId]);
  });

  it("rejects listSupplierListings for non-supplier roles (SR-060)", async () => {
    const { deps, state } = createDeps();
    const service = createListingService(deps);

    await expect(
      service.listSupplierListings({ userId: "requester-1", role: "peminta" }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      httpStatus: 403,
    });

    expect(state.findListingsCalls).toHaveLength(0);
  });

  it("rejects listSupplierListings for unverified suppliers (SR-060)", async () => {
    const { deps, state } = createDeps({
      findSupplierVerification: async () =>
        await Promise.resolve({
          verificationStatus: "pending" as const,
          hasActiveSubmission: false,
        }),
    });

    const service = createListingService(deps);

    await expect(
      service.listSupplierListings(SUPPLIER_ACTOR),
    ).rejects.toMatchObject({
      code: "SUPPLIER_UNVERIFIED",
      httpStatus: 403,
    });

    expect(state.findListingsCalls).toHaveLength(0);
  });

  it("returns owned listing detail for the owner", async () => {
    const { deps } = createDeps();
    const service = createListingService(deps);

    const listing = await service.getSupplierListingById(
      SUPPLIER_ACTOR,
      SAMPLE_LISTING_ID,
    );

    expect(listing.id).toBe(SAMPLE_LISTING_ID);
    expect(listing.photos).toHaveLength(1);
  });

  it("rejects reading another supplier's listing (SR-060)", async () => {
    const { deps, state } = createDeps({
      findListingByIdForOwnership: async () =>
        await Promise.resolve({
          supplierUserId: "supplier-other",
          listing: SAMPLE_LISTING_DETAIL,
        }),
    });

    const service = createListingService(deps);

    await expect(
      service.getSupplierListingById(SUPPLIER_ACTOR, SAMPLE_LISTING_ID),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      httpStatus: 403,
    });

    expect(state.securityEvents).toContainEqual(
      expect.objectContaining({
        event: "listing.read_owned.forbidden_owner",
        outcome: "denied",
      }),
    );
  });

  it("returns NOT_FOUND when listing id is invalid or does not exist", async () => {
    const { deps } = createDeps({
      findListingByIdForOwnership: async () => await Promise.resolve(null),
    });

    const service = createListingService(deps);

    await expect(
      service.getSupplierListingById(SUPPLIER_ACTOR, "not-a-uuid"),
    ).rejects.toMatchObject({
      code: "NOT_FOUND",
      httpStatus: 404,
    });

    await expect(
      service.getSupplierListingById(SUPPLIER_ACTOR, SAMPLE_LISTING_ID),
    ).rejects.toMatchObject({
      code: "NOT_FOUND",
      httpStatus: 404,
    });
  });

  it("updates an owned listing and transitions stock status consistently (SR-061)", async () => {
    const { deps } = createDeps();
    const service = createListingService(deps);

    const updateInput: UpdateListingInput = {
      ...VALID_INPUT,
      listingId: SAMPLE_LISTING_ID,
      expectedVersion: 1,
      stockQuantity: 0,
      pricePerUnit: 18_000,
    };

    const updated = await service.updateListing(SUPPLIER_ACTOR, updateInput);

    expect(updated.status).toBe("out_of_stock");
    expect(updated.version).toBe(2);
    expect(updated.pricePerUnit).toBe(18_000);
  });

  it("keeps a closed listing closed even when stock is updated > 0 (SR-061)", async () => {
    const { deps } = createDeps({
      findListingByIdForOwnership: async () =>
        await Promise.resolve({
          supplierUserId: SUPPLIER_ACTOR.userId,
          listing: { ...SAMPLE_LISTING_DETAIL, status: "closed" as const },
        }),
    });

    const service = createListingService(deps);

    const updated = await service.updateListing(SUPPLIER_ACTOR, {
      ...VALID_INPUT,
      listingId: SAMPLE_LISTING_ID,
      expectedVersion: 1,
      stockQuantity: 10,
    });

    expect(updated.status).toBe("closed");
  });

  it("rejects updating another supplier's listing (SR-060)", async () => {
    const { deps, state } = createDeps({
      findListingByIdForOwnership: async () =>
        await Promise.resolve({
          supplierUserId: "supplier-other",
          listing: SAMPLE_LISTING_DETAIL,
        }),
    });

    const service = createListingService(deps);

    await expect(
      service.updateListing(SUPPLIER_ACTOR, {
        ...VALID_INPUT,
        listingId: SAMPLE_LISTING_ID,
        expectedVersion: 1,
      }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      httpStatus: 403,
    });

    expect(state.updateCalls).toHaveLength(0);
  });

  it("locks listingType and unit when active transactions exist (SR-057)", async () => {
    const { deps, state } = createDeps({
      findListingByIdForOwnership: async () =>
        await Promise.resolve({
          supplierUserId: SUPPLIER_ACTOR.userId,
          listing: { ...SAMPLE_LISTING_DETAIL, hasActiveTransactions: true },
        }),
    });

    const service = createListingService(deps);

    await expect(
      service.updateListing(SUPPLIER_ACTOR, {
        ...VALID_INPUT,
        listingId: SAMPLE_LISTING_ID,
        expectedVersion: 1,
        unit: "pcs",
      }),
    ).rejects.toMatchObject({
      code: "FIELD_LOCKED",
      httpStatus: 422,
    });

    expect(state.updateCalls).toHaveLength(0);

    const updatedPrice = await service.updateListing(SUPPLIER_ACTOR, {
      ...VALID_INPUT,
      listingId: SAMPLE_LISTING_ID,
      expectedVersion: 1,
      pricePerUnit: 20_000,
    });

    expect(updatedPrice.pricePerUnit).toBe(20_000);
  });

  it("rejects stale version with latest stock details (SR-047)", async () => {
    const { deps } = createDeps({
      updateListingWithOptimisticLock: async () =>
        await Promise.resolve({
          status: "stale_version" as const,
          currentStockQuantity: 7,
          currentVersion: 3,
        }),
    });

    const service = createListingService(deps);

    await expect(
      service.updateListing(SUPPLIER_ACTOR, {
        ...VALID_INPUT,
        listingId: SAMPLE_LISTING_ID,
        expectedVersion: 1,
      }),
    ).rejects.toMatchObject({
      code: "STALE_VERSION",
      httpStatus: 409,
      details: {
        currentStockQuantity: 7,
        currentVersion: 3,
      },
    });
  });

  it("closes an owned listing and blocks non-owner or duplicate close (SR-060, SR-061)", async () => {
    const { deps } = createDeps({
      closeListingAtomically: async ({ listingId }) =>
        await Promise.resolve({
          id: listingId,
          status: "closed" as const,
          closedAt: "2026-12-13T12:00:00.000Z",
          rejectedFreeRequestCount: 2,
        }),
    });

    const service = createListingService(deps);

    const closed = await service.closeListing(
      SUPPLIER_ACTOR,
      SAMPLE_LISTING_ID,
    );

    expect(closed.status).toBe("closed");
    expect(closed.rejectedFreeRequestCount).toBe(2);

    const { deps: nonOwnerDeps } = createDeps({
      findListingByIdForOwnership: async () =>
        await Promise.resolve({
          supplierUserId: "supplier-other",
          listing: SAMPLE_LISTING_DETAIL,
        }),
    });

    await expect(
      createListingService(nonOwnerDeps).closeListing(
        SUPPLIER_ACTOR,
        SAMPLE_LISTING_ID,
      ),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      httpStatus: 403,
    });

    const { deps: alreadyClosedDeps } = createDeps({
      findListingByIdForOwnership: async () =>
        await Promise.resolve({
          supplierUserId: SUPPLIER_ACTOR.userId,
          listing: { ...SAMPLE_LISTING_DETAIL, status: "closed" as const },
        }),
    });

    await expect(
      createListingService(alreadyClosedDeps).closeListing(
        SUPPLIER_ACTOR,
        SAMPLE_LISTING_ID,
      ),
    ).rejects.toMatchObject({
      code: "INVALID_STATE_TRANSITION",
      httpStatus: 409,
    });
  });

  it("blocks closed, out-of-stock, and expired food listings from accepting orders/requests (SR-061)", () => {
    const now = new Date("2026-12-15T10:00:00.000Z");

    expect(() => {
      assertListingAcceptsTransactions(
        {
          status: "active",
          stockQuantity: 5,
          foodExpiresAt: "2026-12-15T12:00:00.000Z",
        },
        now,
      );
    }).not.toThrow();

    expect(() => {
      assertListingAcceptsTransactions(
        {
          status: "active",
          stockQuantity: 5,
          foodExpiresAt: "2026-12-15T09:59:59.000Z",
        },
        now,
      );
    }).toThrow(DomainError);

    expect(() => {
      assertListingAcceptsTransactions({ status: "closed", stockQuantity: 5 });
    }).toThrow(DomainError);

    expect(() => {
      assertListingAcceptsTransactions({
        status: "out_of_stock",
        stockQuantity: 0,
      });
    }).toThrow(DomainError);
  });

  it("creates a bahan_sisa_makanan listing and records foodSafetyConfirmedAt for human consumption", async () => {
    const { deps, state } = createDeps();
    const service = createListingService(deps);
    const expiresAt = new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString();

    const created = await service.createListing(SUPPLIER_ACTOR, {
      ...VALID_INPUT,
      category: "bahan_sisa_makanan",
      title: "Roti Tawar Surplus Produksi",
      description:
        "Roti tawar berlebih dari batch pagi, disimpan rapi dan masih layak konsumsi.",
      foodUsage: "konsumsi_manusia",
      foodExpiresAt: expiresAt,
      foodStorageCondition: "suhu_ruang",
      foodPackagingCondition: "tersegel",
      foodHalalStatus: "halal",
      foodPickupWindow: "Hari ini 17.00-21.00",
      foodSafetyConfirmed: true,
    });

    expect(created.category).toBe("bahan_sisa_makanan");
    expect(created.foodUsage).toBe("konsumsi_manusia");
    expect(created.foodExpiresAt).toBe(expiresAt);
    expect(created.foodSafetyConfirmedAt).not.toBeNull();
    expect(state.insertCalls[0]?.foodSafetyConfirmedAt).toBeInstanceOf(Date);
  });

  it("locks food condition fields on update when listing has active transactions", async () => {
    const futureExpiresAt = new Date(
      Date.now() + 4 * 60 * 60 * 1000,
    ).toISOString();
    const existingFoodListing: SupplierListingDetail = {
      ...SAMPLE_LISTING_DETAIL,
      category: "bahan_sisa_makanan",
      foodUsage: "konsumsi_manusia",
      foodExpiresAt: futureExpiresAt,
      foodStorageCondition: "chiller",
      foodPackagingCondition: "tersegel",
      foodHalalStatus: "halal",
      foodPickupWindow: "Hari ini 17.00-20.00",
      foodSafetyConfirmedAt: "2026-12-15T06:00:00.000Z",
      hasActiveTransactions: true,
    };

    const { deps } = createDeps({
      findListingByIdForOwnership: async () =>
        await Promise.resolve({
          supplierUserId: SUPPLIER_ACTOR.userId,
          listing: existingFoodListing,
        }),
    });

    const service = createListingService(deps);

    const payload: UpdateListingInput = {
      listingId: SAMPLE_LISTING_ID,
      expectedVersion: 1,
      ...VALID_INPUT,
      category: "bahan_sisa_makanan",
      foodUsage: "konsumsi_manusia",
      foodExpiresAt: futureExpiresAt,
      foodStorageCondition: "freezer",
      foodPackagingCondition: "tersegel",
      foodHalalStatus: "halal",
      foodPickupWindow: "Hari ini 17.00-20.00",
      foodSafetyConfirmed: true,
    };

    await expect(
      service.updateListing(SUPPLIER_ACTOR, payload),
    ).rejects.toMatchObject({
      code: "FIELD_LOCKED",
      httpStatus: 422,
    });
  });

  it("closes expired food listings atomically and logs a security event", async () => {
    const { deps, state } = createDeps({
      closeExpiredFoodListingsAtomically: async () =>
        await Promise.resolve({
          closedListingIds: [SAMPLE_LISTING_ID],
          closedCount: 1,
          rejectedFreeRequestCount: 2,
        }),
    });

    const service = createListingService(deps);
    const result = await service.closeExpiredFoodListings(
      new Date("2026-12-15T12:00:00.000Z"),
    );

    expect(result).toEqual({
      closedListingIds: [SAMPLE_LISTING_ID],
      closedCount: 1,
      rejectedFreeRequestCount: 2,
    });
    expect(state.securityEvents).toContainEqual(
      expect.objectContaining({
        event: "listing.expire_food.succeeded",
        outcome: "success",
      }),
    );
  });
});
