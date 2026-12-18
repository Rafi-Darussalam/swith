import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findMany: vi.fn(),
  reconcileExpiry: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    freeRequest: {
      findMany: mocks.findMany,
    },
  },
}));

vi.mock("./free-request-prisma-adapter", () => ({
  reconcileRequesterFreeRequestExpiry: mocks.reconcileExpiry,
}));

import { getRequesterFreeRequests } from "./free-request-read-service";

const REQUESTER = { userId: "requester-1", role: "peminta" as const };

describe("getRequesterFreeRequests (US505)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.reconcileExpiry.mockResolvedValue(undefined);
  });

  it("reconciles runtime expiry then returns only the requester's snapshot allowlist", async () => {
    mocks.findMany.mockResolvedValue([
      {
        id: "request-1",
        listingTitleSnapshot: "Sisa kain",
        quantity: 4,
        listingUnitSnapshot: "kg",
        note: "<b>Catatan</b>",
        status: "rejected",
        createdAt: new Date("2026-12-15T10:00:00.000Z"),
        rejectionReason: "Barang tidak sesuai",
      },
    ]);

    const result = await getRequesterFreeRequests(REQUESTER);

    expect(mocks.reconcileExpiry).toHaveBeenCalledWith(
      REQUESTER.userId,
      expect.any(Date),
    );
    expect(mocks.findMany).toHaveBeenCalledWith({
      where: { requesterUserId: REQUESTER.userId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: {
        id: true,
        listingTitleSnapshot: true,
        quantity: true,
        listingUnitSnapshot: true,
        note: true,
        status: true,
        createdAt: true,
        rejectionReason: true,
      },
    });
    expect(result).toEqual([
      {
        id: "request-1",
        listingTitle: "Sisa kain",
        quantity: 4,
        unit: "kg",
        note: "<b>Catatan</b>",
        status: "rejected",
        submittedAt: "2026-12-15T10:00:00.000Z",
        rejectionReason: "Barang tidak sesuai",
      },
    ]);
    expect(result[0]).not.toHaveProperty("requesterUserId");
    expect(result[0]).not.toHaveProperty("supplierUserId");
    expect(result[0]).not.toHaveProperty("requesterWhatsappSnapshot");
  });

  it("returns an empty array for a requester with no submitted requests", async () => {
    mocks.findMany.mockResolvedValue([]);

    await expect(getRequesterFreeRequests(REQUESTER)).resolves.toEqual([]);
  });

  it("rejects unauthenticated actors before touching persistence", async () => {
    await expect(
      getRequesterFreeRequests({ userId: " ", role: "peminta" }),
    ).rejects.toMatchObject({ code: "UNAUTHENTICATED", httpStatus: 401 });

    expect(mocks.reconcileExpiry).not.toHaveBeenCalled();
    expect(mocks.findMany).not.toHaveBeenCalled();
  });

  it.each(["pemasok", "admin"] as const)(
    "forbids the %s role and keeps Admin isolated from E5",
    async (role) => {
      await expect(
        getRequesterFreeRequests({ userId: "someone", role }),
      ).rejects.toMatchObject({ code: "FORBIDDEN", httpStatus: 403 });

      expect(mocks.reconcileExpiry).not.toHaveBeenCalled();
      expect(mocks.findMany).not.toHaveBeenCalled();
    },
  );
});
