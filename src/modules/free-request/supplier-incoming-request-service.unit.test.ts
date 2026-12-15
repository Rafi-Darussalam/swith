import { describe, expect, it, vi } from "vitest";

import { DomainError } from "@/lib/errors";
import type { SupplierListingDetail } from "@/modules/listing/listing-service";

import { createSupplierIncomingRequestService } from "./supplier-incoming-request-service";

const LISTING_ID = "0193d8b4-7c2a-7b10-9e4f-1a2b3c4d5e6f";
const LISTING = {
  id: LISTING_ID,
  listingType: "free",
  title: "Sisa kain katun",
  unit: "kg",
} as SupplierListingDetail;
const REQUESTS = [
  {
    id: "request-1",
    requesterName: "UMKM Karya",
    requesterType: "umkm",
    requesterRegencyName: "Kota Bandung",
    requesterDistrictName: "Sukasari",
    quantity: 3,
    unit: "kg",
    note: null,
    status: "pending" as const,
    createdAt: new Date("2026-12-15T08:00:00.000Z"),
  },
];

describe("createSupplierIncomingRequestService (US502)", () => {
  it("returns request snapshots without contact data", async () => {
    const findIncomingRequests = vi.fn().mockResolvedValue(REQUESTS);
    const service = createSupplierIncomingRequestService({
      getOwnedListing: vi.fn().mockResolvedValue(LISTING),
      findIncomingRequests,
    });
    const result = await service.listSupplierIncomingRequests(
      { userId: "supplier-1", role: "pemasok" },
      LISTING_ID,
    );

    expect(result.listing).toEqual({
      id: LISTING_ID,
      title: "Sisa kain katun",
      unit: "kg",
    });
    expect(result.requests[0]).toMatchObject({
      requesterName: "UMKM Karya",
      requesterType: "umkm",
      requesterDistrictName: "Sukasari",
      requesterRegencyName: "Kota Bandung",
      quantity: 3,
      unit: "kg",
      submittedAt: "2026-12-15T08:00:00.000Z",
    });
    expect(result.requests[0]).not.toHaveProperty("requesterWhatsappSnapshot");
    expect(findIncomingRequests).toHaveBeenCalledWith(LISTING_ID);
  });

  it("denies non-supplier roles before persistence access", async () => {
    const getOwnedListing = vi.fn();
    const findIncomingRequests = vi.fn();
    const service = createSupplierIncomingRequestService({
      getOwnedListing,
      findIncomingRequests,
    });

    await expect(
      service.listSupplierIncomingRequests(
        { userId: "admin-1", role: "admin" },
        LISTING_ID,
      ),
    ).rejects.toMatchObject({ code: "FORBIDDEN", httpStatus: 403 });
    expect(getOwnedListing).not.toHaveBeenCalled();
    expect(findIncomingRequests).not.toHaveBeenCalled();
  });

  it("rejects invalid listing IDs before persistence access", async () => {
    const getOwnedListing = vi.fn();
    const findIncomingRequests = vi.fn();
    const service = createSupplierIncomingRequestService({
      getOwnedListing,
      findIncomingRequests,
    });

    await expect(
      service.listSupplierIncomingRequests(
        { userId: "supplier-1", role: "pemasok" },
        "invalid",
      ),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(getOwnedListing).not.toHaveBeenCalled();
    expect(findIncomingRequests).not.toHaveBeenCalled();
  });

  it("does not query incoming requests for paid listings", async () => {
    const findIncomingRequests = vi.fn();
    const service = createSupplierIncomingRequestService({
      getOwnedListing: vi
        .fn()
        .mockResolvedValue({ ...LISTING, listingType: "paid" }),
      findIncomingRequests,
    });

    await expect(
      service.listSupplierIncomingRequests(
        { userId: "supplier-1", role: "pemasok" },
        LISTING_ID,
      ),
    ).rejects.toBeInstanceOf(DomainError);
    expect(findIncomingRequests).not.toHaveBeenCalled();
  });

  it("requires an authenticated actor", async () => {
    const getOwnedListing = vi.fn();
    const service = createSupplierIncomingRequestService({
      getOwnedListing,
      findIncomingRequests: vi.fn(),
    });

    await expect(
      service.listSupplierIncomingRequests(
        { userId: " ", role: "pemasok" },
        LISTING_ID,
      ),
    ).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
    expect(getOwnedListing).not.toHaveBeenCalled();
  });
});
