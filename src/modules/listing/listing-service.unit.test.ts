import { describe, expect, it, vi } from "vitest";

import { DomainError } from "@/lib/errors";
import type { CreateListingInput } from "@/shared/schemas/listing";

import { createListingService } from "./listing-service";
import type { ListingActor, ListingServiceDependencies } from "./listing-service";

const SUPPLIER_ACTOR: ListingActor = {
  userId: "supplier-1",
  role: "pemasok",
};

const VALID_INPUT: CreateListingInput = {
  category: "bahan_sisa_produksi",
  listingType: "paid",
  title: "Kain Perca Katun Combed 30s",
  description: "Sisa potongan kain katun bersih dan layak pakai untuk kerajinan.",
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

const createDeps = (overrides: Partial<ListingServiceDependencies> = {}) =>
  ({
    findSupplierVerification: vi.fn(
      async () =>
        await Promise.resolve({
          verificationStatus: "verified" as const,
          hasActiveSubmission: true,
        })
    ),
    isValidRegion: vi.fn(async () => await Promise.resolve(true)),
    insertListing: vi.fn<ListingServiceDependencies["insertListing"]>(
      async (params) =>
        await Promise.resolve({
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
        })
    ),
    logSecurityEvent: vi.fn(),
    ...overrides,
  }) satisfies ListingServiceDependencies;

describe("createListingService", () => {
  it("creates an active paid listing for a verified supplier", async () => {
    const deps = createDeps();
    const service = createListingService(deps);

    const created = await service.createListing(SUPPLIER_ACTOR, VALID_INPUT);

    expect(created.status).toBe("active");
    expect(created.pricePerUnit).toBe(15_000);
    expect(deps.insertListing).toHaveBeenCalledWith(
      expect.objectContaining({
        supplierUserId: SUPPLIER_ACTOR.userId,
        pricePerUnit: 15_000,
      })
    );
  });

  it("creates an active free listing with null pricePerUnit", async () => {
    const deps = createDeps();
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
    const deps = createDeps();
    const service = createListingService(deps);

    await expect(
      service.createListing(
        { userId: "requester-1", role: "peminta" },
        VALID_INPUT
      )
    ).rejects.toThrow(DomainError);

    expect(deps.insertListing).not.toHaveBeenCalled();
  });

  it("rejects unverified suppliers regardless of status (SR-060)", async () => {
    for (const status of ["unsubmitted", "pending", "rejected"] as const) {
      const deps = createDeps({
        findSupplierVerification: vi.fn(
          async () =>
            await Promise.resolve({
              verificationStatus: status,
              hasActiveSubmission: false,
            })
        ),
      });

      const service = createListingService(deps);

      await expect(
        service.createListing(SUPPLIER_ACTOR, VALID_INPUT)
      ).rejects.toMatchObject({
        code: "SUPPLIER_UNVERIFIED",
        httpStatus: 403,
      });

      expect(deps.insertListing).not.toHaveBeenCalled();
    }
  });

  it("rejects invalid regency/district combinations", async () => {
    const deps = createDeps({
      isValidRegion: vi.fn(async () => await Promise.resolve(false)),
    });

    const service = createListingService(deps);

    await expect(
      service.createListing(SUPPLIER_ACTOR, VALID_INPUT)
    ).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
      httpStatus: 400,
    });

    expect(deps.insertListing).not.toHaveBeenCalled();
  });

  it("rejects duplicate photo storage keys", async () => {
    const deps = createDeps();
    const service = createListingService(deps);

    await expect(
      service.createListing(SUPPLIER_ACTOR, {
        ...VALID_INPUT,
        photos: [VALID_INPUT.photos[0], VALID_INPUT.photos[0]],
      })
    ).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
      httpStatus: 400,
    });

    expect(deps.insertListing).not.toHaveBeenCalled();
  });
});
