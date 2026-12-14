import { beforeEach, describe, expect, it, vi } from "vitest";

const { prisma } = vi.hoisted(() => ({
  prisma: {
    regency: { findFirst: vi.fn() },
    district: { findFirst: vi.fn() },
    listing: {
      findMany: vi.fn(),
      count: vi.fn(),
      findFirst: vi.fn(),
    },
  },
}));

vi.mock("@/lib/prisma", () => ({ prisma }));

import {
  findActiveDistrictById,
  findActiveRegencyById,
  findPublicListingDetailById,
  findPublicListings,
} from "./public-listing-queries";

describe("public listing queries", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("looks up only active regencies", async () => {
    prisma.regency.findFirst.mockResolvedValue({ id: "regency-1" });

    await expect(findActiveRegencyById("regency-1")).resolves.toEqual({
      id: "regency-1",
    });

    expect(prisma.regency.findFirst).toHaveBeenCalledWith({
      where: { id: "regency-1", isActive: true },
      select: { id: true },
    });
  });

  it("scopes active district lookups to the selected regency", async () => {
    prisma.district.findFirst.mockResolvedValue({ id: "district-1" });

    await findActiveDistrictById("district-1", "regency-1");

    expect(prisma.district.findFirst).toHaveBeenCalledWith({
      where: {
        id: "district-1",
        isActive: true,
        regencyId: "regency-1",
      },
      select: { id: true },
    });
  });

  it("queries active listings with filters, stable ordering, and pagination", async () => {
    prisma.listing.findMany.mockResolvedValue([]);
    prisma.listing.count.mockResolvedValue(0);

    await expect(
      findPublicListings({
        page: 2,
        limit: 10,
        type: "paid",
        category: "bahan_sisa_produksi",
        regencyId: "regency-1",
        districtId: "district-1",
        q: " kain ",
      }),
    ).resolves.toEqual([[], 0]);

    const query = prisma.listing.findMany.mock.calls[0]?.[0];

    expect(query).toMatchObject({
      where: {
        status: "active",
        listingType: "paid",
        category: "bahan_sisa_produksi",
        regencyId: "regency-1",
        districtId: "district-1",
        OR: [
          { title: { contains: "kain", mode: "insensitive" } },
          { description: { contains: "kain", mode: "insensitive" } },
        ],
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: 10,
      take: 10,
    });
    expect(prisma.listing.count).toHaveBeenCalledWith({
      where: query?.where,
    });
  });

  it("fetches only active listing details by ID", async () => {
    prisma.listing.findFirst.mockResolvedValue(null);

    await expect(
      findPublicListingDetailById("listing-1"),
    ).resolves.toBeNull();

    expect(prisma.listing.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "listing-1", status: "active" },
      }),
    );
  });
});
