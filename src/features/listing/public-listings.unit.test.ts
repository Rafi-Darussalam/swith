import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMocks = vi.hoisted(() => ({
  regencyFindFirst: vi.fn(),
  districtFindFirst: vi.fn(),
  listingFindMany: vi.fn(),
  listingCount: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    regency: { findFirst: prismaMocks.regencyFindFirst },
    district: { findFirst: prismaMocks.districtFindFirst },
    listing: {
      findMany: prismaMocks.listingFindMany,
      count: prismaMocks.listingCount,
    },
  },
}));

import { getPublicListings } from "./public-listings";

describe("getPublicListings", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMocks.regencyFindFirst.mockResolvedValue({ id: "reg-1" });
    prismaMocks.districtFindFirst.mockResolvedValue({ id: "dist-1" });
    prismaMocks.listingFindMany.mockResolvedValue([]);
    prismaMocks.listingCount.mockResolvedValue(0);
  });

  it("queries only active listings and applies combined filters and pagination", async () => {
    const result = await getPublicListings({
      page: 2,
      limit: 5,
      type: "free",
      category: "barang_berlebih",
      regencyId: "reg-1",
      districtId: "dist-1",
      q: "  Kardus  ",
      sort: "newest",
    });

    expect(prismaMocks.listingFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          status: "active",
          listingType: "free",
          category: "barang_berlebih",
          regencyId: "reg-1",
          districtId: "dist-1",
          OR: [
            { title: { contains: "Kardus", mode: "insensitive" } },
            { description: { contains: "Kardus", mode: "insensitive" } },
          ],
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: 5,
        take: 5,
      }),
    );
    expect(prismaMocks.listingCount).toHaveBeenCalledWith({
      where: expect.objectContaining({ status: "active" }),
    });
    expect(result.meta).toEqual({
      page: 2,
      limit: 5,
      total: 0,
      totalPages: 0,
    });
  });

  it("projects only approved public listing and supplier fields", async () => {
    prismaMocks.listingFindMany.mockResolvedValue([
      {
        id: "listing-1",
        title: "Kardus",
        category: "barang_berlebih",
        listingType: "free",
        stockQuantity: 4,
        unit: "ikat",
        pricePerUnit: null,
        regency: { name: "Kota Bandung" },
        district: { name: "Coblong" },
        photos: [{ storageKey: "listings/photo.png" }],
        supplier: {
          supplierProfile: {
            verificationStatus: "verified",
            activeSubmission: {
              businessName: "CV Contoh",
              businessType: "pabrik",
            },
          },
        },
      },
    ]);
    prismaMocks.listingCount.mockResolvedValue(1);

    const result = await getPublicListings({
      page: 1,
      limit: 20,
      sort: "newest",
    });

    expect(result.data).toEqual([
      {
        id: "listing-1",
        title: "Kardus",
        category: "barang_berlebih",
        listingType: "free",
        stockQuantity: 4,
        unit: "ikat",
        pricePerUnit: null,
        location: {
          regencyName: "Kota Bandung",
          districtName: "Coblong",
        },
        thumbnailUrl: null,
        supplier: {
          businessName: "CV Contoh",
          businessType: "pabrik",
          isVerified: true,
        },
      },
    ]);
    expect(result.data[0]).not.toHaveProperty("supplierUserId");
    expect(result.data[0]?.supplier).not.toHaveProperty("whatsappNumber");
    expect(result.data[0]?.supplier).not.toHaveProperty("payoutAccountNumber");
  });

  it("rejects inactive or mismatched region filters before querying listings", async () => {
    prismaMocks.regencyFindFirst.mockResolvedValue(null);

    await expect(
      getPublicListings({
        page: 1,
        limit: 20,
        regencyId: "inactive-regency",
        districtId: "district-1",
        sort: "newest",
      }),
    ).rejects.toThrow("Kabupaten/kota tidak ditemukan atau tidak aktif.");

    expect(prismaMocks.listingFindMany).not.toHaveBeenCalled();
    expect(prismaMocks.listingCount).not.toHaveBeenCalled();
  });

  it("uses district ownership validation when a district filter is supplied", async () => {
    prismaMocks.districtFindFirst.mockResolvedValue(null);

    await expect(
      getPublicListings({
        page: 1,
        limit: 20,
        regencyId: "reg-1",
        districtId: "district-from-another-regency",
        sort: "newest",
      }),
    ).rejects.toThrow(
      "Kecamatan tidak ditemukan, tidak aktif, atau tidak sesuai dengan kabupaten/kota.",
    );

    expect(prismaMocks.districtFindFirst).toHaveBeenCalledWith({
      where: {
        id: "district-from-another-regency",
        isActive: true,
        regencyId: "reg-1",
      },
      select: { id: true },
    });
    expect(prismaMocks.listingFindMany).not.toHaveBeenCalled();
  });
});
