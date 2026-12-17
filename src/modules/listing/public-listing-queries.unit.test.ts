import { beforeEach, describe, expect, it, vi } from "vitest";

const { prisma } = vi.hoisted(() => ({
  prisma: {
    regency: { findFirst: vi.fn() },
    district: { findFirst: vi.fn() },
    listing: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
    },
    $queryRaw: vi.fn(),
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

  it("uses deterministic keyset ordering and a limit-plus-one lookahead", async () => {
    const createdAtCursor = "2026-12-17T07:17:30.123456Z";
    prisma.$queryRaw.mockResolvedValue([
      { id: "00000000-0000-4000-8000-000000000001", createdAtCursor },
      { id: "00000000-0000-4000-8000-000000000002", createdAtCursor },
      { id: "00000000-0000-4000-8000-000000000003", createdAtCursor },
    ]);
    prisma.listing.findMany.mockResolvedValue([
      {
        id: "00000000-0000-4000-8000-000000000001",
        title: "Kardus",
      },
      {
        id: "00000000-0000-4000-8000-000000000002",
        title: "Kain",
      },
    ]);

    const result = await findPublicListings({
      cursor: {
        createdAt: "2026-12-17T07:17:29.654321Z",
        id: "00000000-0000-4000-8000-000000000009",
      },
      limit: 2,
      type: "paid",
      category: "bahan_sisa_produksi",
      regencyId: "regency-1",
      districtId: "district-1",
      q: " kain ",
    });

    expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
    expect(prisma.listing.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: {
            in: [
              "00000000-0000-4000-8000-000000000001",
              "00000000-0000-4000-8000-000000000002",
            ],
          },
          status: "active",
        },
      }),
    );
    expect(result).toMatchObject({
      listings: [{ id: "00000000-0000-4000-8000-000000000001" }, { id: "00000000-0000-4000-8000-000000000002" }],
      hasNextPage: true,
      nextCursorPosition: {
        createdAt: "2026-12-17T07:17:30.123456Z",
        id: "00000000-0000-4000-8000-000000000002",
      },
    });
  });

  it("does not issue a relation query when the first cursor batch is empty", async () => {
    prisma.$queryRaw.mockResolvedValue([]);

    await expect(
      findPublicListings({
        cursor: undefined,
        limit: 20,
        type: undefined,
        category: undefined,
        regencyId: undefined,
        districtId: undefined,
        q: undefined,
      }),
    ).resolves.toEqual({
      listings: [],
      hasNextPage: false,
      nextCursorPosition: null,
    });

    expect(prisma.listing.findMany).not.toHaveBeenCalled();
  });

  it("fetches only active listing details by ID", async () => {
    prisma.listing.findFirst.mockResolvedValue(null);

    await expect(findPublicListingDetailById("listing-1")).resolves.toBeNull();

    expect(prisma.listing.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "listing-1", status: "active" },
      }),
    );
  });
});
