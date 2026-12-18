import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const prismaMocks = vi.hoisted(() => ({
  listingFindFirst: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    listing: { findFirst: prismaMocks.listingFindFirst },
  },
}));

import { getPublicListingDetail } from "./public-listing-detail";

describe("getPublicListingDetail", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv(
      "PUBLIC_STORAGE_BASE_URL",
      "https://cdn.example.test/public-listings",
    );
  });

  it("returns only the public detail projection for an active listing", async () => {
    prismaMocks.listingFindFirst.mockResolvedValue({
      id: "0193d8b4-7c2a-7b10-9e4f-1a2b3c4d5e6f",
      title: "Kardus Bekas",
      category: "barang_berlebih",
      listingType: "free",
      description: "Kardus bersih untuk kebutuhan pengemasan.",
      stockQuantity: 12,
      unit: "ikat",
      pricePerUnit: null,
      regency: { name: "Kota Bandung" },
      district: { name: "Coblong" },
      photos: [
        { storageKey: "listings/first.png" },
        { storageKey: "listings/second.jpg" },
      ],
      supplier: {
        supplierProfile: {
          verificationStatus: "verified",
          activeSubmission: {
            businessName: "CV Contoh",
            businessType: "pabrik",
            regency: { name: "Kabupaten Bandung" },
            district: { name: "Cileunyi" },
          },
        },
      },
    });

    const result = await getPublicListingDetail(
      "0193d8b4-7c2a-7b10-9e4f-1a2b3c4d5e6f",
    );

    expect(prismaMocks.listingFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: "0193d8b4-7c2a-7b10-9e4f-1a2b3c4d5e6f",
          status: "active",
        },
        select: expect.objectContaining({
          id: true,
          photos: expect.objectContaining({
            orderBy: { sortOrder: "asc" },
            select: { storageKey: true },
          }),
        }),
      }),
    );
    expect(result).toEqual({
      id: "0193d8b4-7c2a-7b10-9e4f-1a2b3c4d5e6f",
      title: "Kardus Bekas",
      category: "barang_berlebih",
      listingType: "free",
      description: "Kardus bersih untuk kebutuhan pengemasan.",
      stockQuantity: 12,
      unit: "ikat",
      pricePerUnit: null,
      location: {
        regencyName: "Kota Bandung",
        districtName: "Coblong",
      },
      photos: [
        "https://cdn.example.test/public-listings/listings/first.png",
        "https://cdn.example.test/public-listings/listings/second.jpg",
      ],
      supplier: {
        businessName: "CV Contoh",
        businessType: "pabrik",
        regencyName: "Kabupaten Bandung",
        districtName: "Cileunyi",
        isVerified: true,
      },
    });
    expect(result).not.toHaveProperty("supplierUserId");
    expect(result?.supplier).not.toHaveProperty("whatsappNumber");
    expect(result?.supplier).not.toHaveProperty("payoutAccountNumber");
  });

  it("preserves absolute external photo URLs and their query strings", async () => {
    const externalPhotoUrl =
      "https://images.unsplash.com/photo-1558618666-fcd25c85cd64?auto=format&fit=crop&w=1200&q=80&ref=listing-photo";

    prismaMocks.listingFindFirst.mockResolvedValue({
      id: "0193d8b4-7c2a-7b10-9e4f-1a2b3c4d5e6f",
      title: "Kardus Bekas",
      category: "barang_berlebih",
      listingType: "free",
      description: "Kardus bersih untuk kebutuhan pengemasan.",
      stockQuantity: 12,
      unit: "ikat",
      pricePerUnit: null,
      regency: { name: "Kota Bandung" },
      district: { name: "Coblong" },
      photos: [{ storageKey: externalPhotoUrl }],
      supplier: {
        supplierProfile: {
          verificationStatus: "verified",
          activeSubmission: {
            businessName: "CV Contoh",
            businessType: "pabrik",
            regency: { name: "Kabupaten Bandung" },
            district: { name: "Cileunyi" },
          },
        },
      },
    });

    const result = await getPublicListingDetail(
      "0193d8b4-7c2a-7b10-9e4f-1a2b3c4d5e6f",
    );

    expect(result?.photos).toEqual([externalPhotoUrl]);
  });

  it("returns null when a listing is not active or does not exist", async () => {
    prismaMocks.listingFindFirst.mockResolvedValue(null);

    await expect(
      getPublicListingDetail("0193d8b4-7c2a-7b10-9e4f-1a2b3c4d5e6f"),
    ).resolves.toBeNull();

    expect(prismaMocks.listingFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: "0193d8b4-7c2a-7b10-9e4f-1a2b3c4d5e6f",
          status: "active",
        },
      }),
    );
  });
});
