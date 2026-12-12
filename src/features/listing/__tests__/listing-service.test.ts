import { beforeEach, describe, expect, it, vi } from "vitest";

const mockPrisma = vi.hoisted(() => ({
  supplierProfile: { findUnique: vi.fn() },
  district: { findFirst: vi.fn() },
  listing: {
    create: vi.fn(),
    findUnique: vi.fn(),
  },
  $transaction: vi.fn(),
}));

const mockDeleteFromStorage = vi.hoisted(() => vi.fn());

vi.mock("@/lib/prisma", () => ({
  prisma: mockPrisma,
}));

vi.mock("@/lib/storage", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/storage")>();
  return {
    ...actual,
    deleteFromStorage: mockDeleteFromStorage,
  };
});

import {
  createListingSchema,
  updateListingSchema,
} from "@/features/listing/schemas";
import {
  closeListing,
  createListing,
  getSupplierListingById,
  listSupplierListings,
  updateListing,
} from "@/features/listing/service";

const LISTING_ID = "0193d8b4-7c2a-7b10-9e4f-1a2b3c4d5e6f";

describe("US-201..204 listing schemas", () => {
  it("requires pricePerUnit for paid listings and forbids it for free listings", () => {
    const base = {
      category: "bahan_sisa_produksi" as const,
      title: "Kain Perca Katun",
      description: "Kain perca katun combed 30s sisa konveksi bersih.",
      stockQuantity: 20,
      unit: "kg",
      regencyId: "3273",
      districtId: "327306",
      photos: [
        {
          storageKey: "listings/sup-1/a.jpg",
          mimeType: "image/jpeg" as const,
          sizeBytes: 1024,
        },
      ],
    };

    expect(
      createListingSchema.safeParse({ ...base, listingType: "paid" }).success
    ).toBe(false);
    expect(
      createListingSchema.safeParse({
        ...base,
        listingType: "paid",
        pricePerUnit: 15_000,
      }).success
    ).toBe(true);
    expect(
      createListingSchema.safeParse({
        ...base,
        listingType: "free",
        pricePerUnit: 1000,
      }).success
    ).toBe(false);
    expect(
      createListingSchema.safeParse({ ...base, listingType: "free" }).success
    ).toBe(true);
  });

  it("requires version when updating stockQuantity (SR-047)", () => {
    expect(
      updateListingSchema.safeParse({
        listingId: LISTING_ID,
        stockQuantity: 10,
      }).success
    ).toBe(false);

    expect(
      updateListingSchema.safeParse({
        listingId: LISTING_ID,
        stockQuantity: 10,
        version: 2,
      }).success
    ).toBe(true);
  });
});

describe("US-201..204 listing service rules", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("blocks unverified supplier from creating a listing (SR-060)", async () => {
    mockPrisma.supplierProfile.findUnique.mockResolvedValue({
      verificationStatus: "pending",
    });

    await expect(
      createListing("sup-1", {
        category: "bahan_sisa_produksi",
        listingType: "free",
        title: "Kain Perca Katun",
        description: "Kain perca katun combed 30s sisa konveksi bersih.",
        stockQuantity: 20,
        unit: "kg",
        regencyId: "3273",
        districtId: "327306",
        photos: [
          {
            storageKey: "listings/sup-1/a.jpg",
            mimeType: "image/jpeg",
            sizeBytes: 1024,
          },
        ],
      })
    ).rejects.toMatchObject({
      code: "SUPPLIER_UNVERIFIED",
      httpStatus: 403,
    });
  });

  it("blocks unverified supplier from reading supplier listings (US-202 / SR-060)", async () => {
    mockPrisma.supplierProfile.findUnique.mockResolvedValue({
      verificationStatus: "unsubmitted",
    });

    await expect(listSupplierListings("sup-1")).rejects.toMatchObject({
      code: "SUPPLIER_UNVERIFIED",
      httpStatus: 403,
    });
  });

  it("returns 404 when reading another supplier's listing (SR-060)", async () => {
    mockPrisma.supplierProfile.findUnique.mockResolvedValue({
      verificationStatus: "verified",
    });
    mockPrisma.listing.findUnique.mockResolvedValue({
      id: LISTING_ID,
      supplierUserId: "sup-other",
    });

    await expect(
      getSupplierListingById("sup-1", LISTING_ID)
    ).rejects.toMatchObject({
      code: "NOT_FOUND",
      httpStatus: 404,
    });
  });

  it("rejects listingType/unit change when active free requests or orders exist (SR-057 / ADR-006)", async () => {
    mockPrisma.$transaction.mockImplementation(
      async (callback: (tx: unknown) => Promise<unknown>) =>
        await callback({
          $queryRaw: vi.fn().mockResolvedValue([]),
          listing: {
            findUnique: vi.fn().mockResolvedValue({
              id: LISTING_ID,
              supplierUserId: "sup-1",
              listingType: "free",
              unit: "kg",
              pricePerUnit: null,
              stockQuantity: 10,
              status: "active",
              version: 1,
              photos: [],
            }),
          },
          freeRequest: { count: vi.fn().mockResolvedValue(1) },
          order: { count: vi.fn().mockResolvedValue(0) },
        })
    );

    await expect(
      updateListing("sup-1", {
        listingId: LISTING_ID,
        unit: "karung",
      })
    ).rejects.toMatchObject({
      code: "FIELD_LOCKED",
      httpStatus: 422,
    });
  });

  it("rejects stale stock update with currentStock and currentVersion (SR-047)", async () => {
    mockPrisma.$transaction.mockImplementation(
      async (callback: (tx: unknown) => Promise<unknown>) =>
        await callback({
          $queryRaw: vi.fn().mockResolvedValue([]),
          listing: {
            findUnique: vi.fn().mockResolvedValue({
              id: LISTING_ID,
              supplierUserId: "sup-1",
              listingType: "paid",
              unit: "kg",
              pricePerUnit: BigInt(15_000),
              stockQuantity: 7,
              status: "active",
              version: 3,
              photos: [],
            }),
          },
        })
    );

    await expect(
      updateListing("sup-1", {
        listingId: LISTING_ID,
        stockQuantity: 12,
        version: 2,
      })
    ).rejects.toMatchObject({
      code: "STALE_VERSION",
      httpStatus: 409,
      details: { currentStock: 7, currentVersion: 3 },
    });
  });

  it("transitions status active -> out_of_stock at 0 and deletes replaced photos after commit", async () => {
    mockDeleteFromStorage.mockResolvedValue(undefined);
    const updateMock = vi.fn().mockResolvedValue({
      id: LISTING_ID,
      status: "out_of_stock",
      stockQuantity: 0,
      version: 2,
    });

    mockPrisma.$transaction.mockImplementation(
      async (callback: (tx: unknown) => Promise<unknown>) =>
        await callback({
          $queryRaw: vi.fn().mockResolvedValue([]),
          listing: {
            findUnique: vi.fn().mockResolvedValue({
              id: LISTING_ID,
              supplierUserId: "sup-1",
              listingType: "paid",
              unit: "kg",
              pricePerUnit: BigInt(15_000),
              stockQuantity: 5,
              status: "active",
              version: 1,
              photos: [{ storageKey: "listings/sup-1/old.jpg" }],
            }),
            update: updateMock,
          },
          listingPhoto: {
            deleteMany: vi.fn().mockResolvedValue({}),
            createMany: vi.fn().mockResolvedValue({}),
          },
        })
    );

    const res = await updateListing("sup-1", {
      listingId: LISTING_ID,
      stockQuantity: 0,
      version: 1,
      photos: [
        {
          storageKey: "listings/sup-1/new.jpg",
          mimeType: "image/jpeg",
          sizeBytes: 2048,
        },
      ],
    });

    expect(res.status).toBe("out_of_stock");
    expect(updateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: "out_of_stock" }),
      })
    );
    expect(mockDeleteFromStorage).toHaveBeenCalledWith("public-listings", [
      "listings/sup-1/old.jpg",
    ]);
  });

  it("atomically closes listing, rejects pending free requests, and creates notifications (US-204 / SR-046)", async () => {
    const updateManyFreeRequests = vi.fn().mockResolvedValue({ count: 2 });
    const createHistory = vi.fn().mockResolvedValue({ count: 2 });
    const createNotifications = vi.fn().mockResolvedValue({ count: 2 });

    mockPrisma.$transaction.mockImplementation(
      async (callback: (tx: unknown) => Promise<unknown>) =>
        await callback({
          $queryRaw: vi.fn().mockResolvedValue([]),
          listing: {
            findUnique: vi.fn().mockResolvedValue({
              id: LISTING_ID,
              supplierUserId: "sup-1",
              status: "active",
            }),
            update: vi.fn().mockResolvedValue({}),
          },
          freeRequest: {
            findMany: vi.fn().mockResolvedValue([
              {
                id: "fr-1",
                requesterUserId: "req-1",
                listingTitleSnapshot: "Kain Perca",
              },
              {
                id: "fr-2",
                requesterUserId: "req-2",
                listingTitleSnapshot: "Kain Perca",
              },
            ]),
            updateMany: updateManyFreeRequests,
          },
          freeRequestStatusHistory: {
            createMany: createHistory,
          },
          notification: {
            createMany: createNotifications,
          },
        })
    );

    const res = await closeListing("sup-1", LISTING_ID);

    expect(res.status).toBe("closed");
    expect(res.rejectedPendingRequestCount).toBe(2);
    expect(updateManyFreeRequests).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: { in: ["fr-1", "fr-2"] }, status: "pending" },
        data: expect.objectContaining({ status: "rejected" }),
      })
    );
    expect(createHistory).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          freeRequestId: "fr-1",
          actorType: "system",
          fromStatus: "pending",
          toStatus: "rejected",
        }),
        expect.objectContaining({
          freeRequestId: "fr-2",
          actorType: "system",
          fromStatus: "pending",
          toStatus: "rejected",
        }),
      ],
    });
    expect(createNotifications).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          recipientUserId: "req-1",
          category: "free_request_rejected",
          entityType: "free_request",
          entityId: "fr-1",
          dedupKey: "free_request:fr-1:rejected:requester",
        }),
        expect.objectContaining({
          recipientUserId: "req-2",
          category: "free_request_rejected",
          entityType: "free_request",
          entityId: "fr-2",
          dedupKey: "free_request:fr-2:rejected:requester",
        }),
      ],
      skipDuplicates: true,
    });
  });
});
