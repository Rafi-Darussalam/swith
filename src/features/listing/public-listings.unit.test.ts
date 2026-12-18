import { beforeEach, describe, expect, it, vi } from "vitest";

const queryMocks = vi.hoisted(() => ({
  regencyFindFirst: vi.fn(),
  districtFindFirst: vi.fn(),
  findPublicListings: vi.fn(),
}));

vi.mock("@/modules/listing/public-listing-queries", () => ({
  findActiveDistrictById: queryMocks.districtFindFirst,
  findActiveRegencyById: queryMocks.regencyFindFirst,
  findPublicListings: queryMocks.findPublicListings,
}));

import {
  getPublicListings,
  publicListingsQuerySchema,
} from "./public-listings";

const defaultQuery = () => publicListingsQuerySchema.parse({});

describe("getPublicListings", () => {
  beforeEach(() => {
    vi.unstubAllEnvs();
    vi.stubEnv(
      "BETTER_AUTH_SECRET",
      "test-secret-for-public-listing-cursor-signing-only",
    );
    vi.clearAllMocks();
    vi.stubEnv(
      "PUBLIC_STORAGE_BASE_URL",
      "https://cdn.example.test/public-listings",
    );
    queryMocks.regencyFindFirst.mockResolvedValue({ id: "reg-1" });
    queryMocks.districtFindFirst.mockResolvedValue({ id: "dist-1" });
    queryMocks.findPublicListings.mockResolvedValue({
      listings: [],
      hasNextPage: false,
      nextCursorPosition: null,
    });
  });

  it("returns cursor metadata without a count query", async () => {
    const result = await getPublicListings(defaultQuery());

    expect(result).toEqual({
      data: [],
      meta: {
        limit: 20,
        hasNextPage: false,
        nextCursor: null,
      },
    });
    expect(queryMocks.findPublicListings).toHaveBeenCalledWith({
      cursor: undefined,
      limit: 20,
      type: undefined,
      category: undefined,
      regencyId: undefined,
      districtId: undefined,
      q: undefined,
    });
  });

  it("creates a cursor with microsecond precision", async () => {
    queryMocks.findPublicListings.mockResolvedValue({
      listings: [
        {
          id: "00000000-0000-4000-8000-000000000001",
          title: "Kardus",
          category: "barang_berlebih",
          listingType: "free",
          stockQuantity: 4,
          unit: "ikat",
          pricePerUnit: null,
          regency: { name: "Kota Bandung" },
          district: { name: "Coblong" },
          photos: [],
          supplier: { supplierProfile: null },
        },
      ],
      hasNextPage: true,
      nextCursorPosition: {
        id: "00000000-0000-4000-8000-000000000001",
        createdAt: "2026-12-17T07:17:30.123456Z",
      },
    });

    const result = await getPublicListings(defaultQuery());
    const cursor = result.meta.nextCursor;

    expect(result.meta.hasNextPage).toBe(true);
    expect(cursor).toBeTruthy();

    const secondPageQuery = publicListingsQuerySchema.parse({ cursor });
    await getPublicListings(secondPageQuery);

    expect(queryMocks.findPublicListings).toHaveBeenLastCalledWith(
      expect.objectContaining({
        cursor: {
          id: "00000000-0000-4000-8000-000000000001",
          createdAt: "2026-12-17T07:17:30.123456Z",
        },
      }),
    );
  });

  it("rejects malformed and filter-mismatched cursors", async () => {
    expect(() =>
      publicListingsQuerySchema.parse({ cursor: "not a cursor!" }),
    ).toThrow();

    queryMocks.findPublicListings.mockResolvedValueOnce({
      listings: [],
      hasNextPage: true,
      nextCursorPosition: {
        id: "00000000-0000-4000-8000-000000000001",
        createdAt: "2026-12-17T07:17:30.123456Z",
      },
    });

    const firstPage = await getPublicListings({
      ...defaultQuery(),
      q: "kardus",
    });
    const mismatched = publicListingsQuerySchema.parse({
      cursor: firstPage.meta.nextCursor,
      q: "plastik",
    });

    await expect(getPublicListings(mismatched)).rejects.toThrow(
      "Cursor tidak valid atau tidak sesuai dengan filter pencarian.",
    );

    const encodedPayload = Buffer.from(
      firstPage.meta.nextCursor ?? "",
      "base64url",
    ).toString("utf8");
    const tamperedPayload = JSON.parse(encodedPayload) as {
      id: string;
      signature: string;
    };
    tamperedPayload.id = "00000000-0000-4000-8000-000000000002";
    const tamperedCursor = Buffer.from(
      JSON.stringify(tamperedPayload),
      "utf8",
    ).toString("base64url");
    const tamperedQuery = publicListingsQuerySchema.parse({
      cursor: tamperedCursor,
      q: "kardus",
    });

    await expect(getPublicListings(tamperedQuery)).rejects.toThrow(
      "Cursor tidak valid atau tidak sesuai dengan filter pencarian.",
    );
  });

  it("rejects offset pagination and unknown parameters", () => {
    expect(() => publicListingsQuerySchema.parse({ page: 1 })).toThrow();
    expect(() => publicListingsQuerySchema.parse({ limit: 31 })).toThrow();
    expect(() => publicListingsQuerySchema.parse({ limit: 0 })).toThrow();
    expect(() =>
      publicListingsQuerySchema.parse({ type: "invalid" }),
    ).toThrow();
  });

  it("validates region ownership before querying listings", async () => {
    queryMocks.regencyFindFirst.mockResolvedValue(null);

    await expect(
      getPublicListings({
        ...defaultQuery(),
        regencyId: "inactive-regency",
        districtId: "district-1",
      }),
    ).rejects.toThrow("Kabupaten/kota tidak ditemukan atau tidak aktif.");

    expect(queryMocks.findPublicListings).not.toHaveBeenCalled();
  });

  it("maps only approved public listing and supplier fields", async () => {
    queryMocks.findPublicListings.mockResolvedValue({
      listings: [
        {
          id: "00000000-0000-4000-8000-000000000001",
          title: "Kardus",
          category: "barang_berlebih",
          listingType: "free",
          stockQuantity: 4,
          unit: "ikat",
          pricePerUnit: null,
          regency: { name: "Kota Bandung" },
          district: { name: "Coblong" },
          photos: [
            { storageKey: "listings/00000000-0000-4000-8000-000000000002.png" },
          ],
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
      ],
      hasNextPage: false,
      nextCursorPosition: null,
    });

    const result = await getPublicListings(defaultQuery());

    expect(result.data).toEqual([
      {
        id: "00000000-0000-4000-8000-000000000001",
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
        thumbnailUrl:
          "https://cdn.example.test/public-listings/listings/00000000-0000-4000-8000-000000000002.png",
        supplier: {
          businessName: "CV Contoh",
          businessType: "pabrik",
          isVerified: true,
        },
      },
    ]);
    expect(result.data[0]?.supplier).not.toHaveProperty("whatsappNumber");
    expect(result.data[0]?.supplier).not.toHaveProperty("payoutAccountNumber");
  });
});
