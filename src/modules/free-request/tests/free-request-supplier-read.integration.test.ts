import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { DomainError } from "@/lib/errors";

import {
  disconnectTestPrisma,
  getTestPrisma,
} from "../../../../test/helpers/db";
import { getSupplierFreeRequestsForListing } from "../free-request-read-service";

const RUN_TAG = randomUUID().slice(0, 8);
const OWNER_ID = "read-owner-" + RUN_TAG;
const OTHER_SUPPLIER_ID = "read-other-" + RUN_TAG;
const REQUESTER_ID = "read-requester-" + RUN_TAG;
const ADMIN_ID = "read-admin-" + RUN_TAG;
const REGENCY_ID = "rr-" + RUN_TAG;
const DISTRICT_ID = "rd-" + RUN_TAG;
const OWNER_LISTING_ID = randomUUID();
const OTHER_LISTING_ID = randomUUID();
const REQUEST_IDS = [randomUUID(), randomUUID(), randomUUID()];

const createRequest = async (
  id: string,
  listingId: string,
  createdAt: Date,
  overrides: Partial<{
    requesterNameSnapshot: string;
    quantity: number;
    status: "pending" | "approved";
  }> = {},
) => {
  const prisma = getTestPrisma();

  return await prisma.freeRequest.create({
    data: {
      id,
      listingId,
      supplierUserId:
        listingId === OWNER_LISTING_ID ? OWNER_ID : OTHER_SUPPLIER_ID,
      requesterUserId: REQUESTER_ID,
      quantity: 3,
      note: "Catatan snapshot",
      listingTitleSnapshot: "Judul barang saat pengajuan",
      listingUnitSnapshot: "karung-snapshot",
      requesterNameSnapshot: "Nama Peminta Snapshot",
      requesterTypeSnapshot: "umkm",
      requesterRegencyNameSnapshot: "Kabupaten Snapshot",
      requesterDistrictNameSnapshot: "Kecamatan Snapshot",
      requesterWhatsappSnapshot: "6281234567890",
      status: "pending",
      expiresAt: new Date("2027-01-01T00:00:00.000Z"),
      createdAt,
      updatedAt: createdAt,
      ...overrides,
    },
  });
};

describe("Supplier Free Request read model (US502, SR-045, SR-048, SR-051, SR-052)", () => {
  beforeAll(async () => {
    const prisma = getTestPrisma();

    await prisma.regency.create({
      data: {
        id: REGENCY_ID,
        name: "Read Model Regency " + RUN_TAG,
        districts: {
          create: {
            id: DISTRICT_ID,
            name: "Read Model District " + RUN_TAG,
          },
        },
      },
    });

    await prisma.user.createMany({
      data: [
        {
          id: OWNER_ID,
          name: "Owner Supplier",
          email: OWNER_ID + "@example.test",
          role: "pemasok",
        },
        {
          id: OTHER_SUPPLIER_ID,
          name: "Other Supplier",
          email: OTHER_SUPPLIER_ID + "@example.test",
          role: "pemasok",
        },
        {
          id: REQUESTER_ID,
          name: "Current Requester Account Name",
          email: REQUESTER_ID + "@example.test",
          role: "peminta",
        },
        {
          id: ADMIN_ID,
          name: "Read Model Admin",
          email: ADMIN_ID + "@example.test",
          role: "admin",
        },
      ],
    });

    await prisma.listing.createMany({
      data: [
        {
          id: OWNER_LISTING_ID,
          supplierUserId: OWNER_ID,
          category: "barang_berlebih",
          listingType: "free",
          title: "Owner Free Listing",
          description: "Fixture listing milik supplier pemilik.",
          stockQuantity: 20,
          unit: "karung-current",
          pricePerUnit: null,
          regencyId: REGENCY_ID,
          districtId: DISTRICT_ID,
          status: "active",
        },
        {
          id: OTHER_LISTING_ID,
          supplierUserId: OTHER_SUPPLIER_ID,
          category: "barang_berlebih",
          listingType: "free",
          title: "Other Supplier Free Listing",
          description: "Fixture listing milik supplier lain.",
          stockQuantity: 20,
          unit: "karung-current",
          pricePerUnit: null,
          regencyId: REGENCY_ID,
          districtId: DISTRICT_ID,
          status: "active",
        },
      ],
    });

    await createRequest(
      REQUEST_IDS[0]!,
      OWNER_LISTING_ID,
      new Date("2026-12-10T00:00:00.000Z"),
      {
        requesterNameSnapshot: "Requester First Snapshot",
        quantity: 2,
        status: "pending",
      },
    );
    await createRequest(
      REQUEST_IDS[1]!,
      OWNER_LISTING_ID,
      new Date("2026-12-12T00:00:00.000Z"),
      {
        requesterNameSnapshot: "Requester Second Snapshot",
        quantity: 4,
        status: "approved",
      },
    );
    await createRequest(
      REQUEST_IDS[2]!,
      OTHER_LISTING_ID,
      new Date("2026-12-11T00:00:00.000Z"),
      { requesterNameSnapshot: "Other Owner Snapshot" },
    );
  });

  afterAll(async () => {
    const prisma = getTestPrisma();

    await prisma.freeRequestStatusHistory.deleteMany({
      where: { freeRequestId: { in: REQUEST_IDS } },
    });
    await prisma.freeRequest.deleteMany({
      where: { id: { in: REQUEST_IDS } },
    });
    await prisma.listing.deleteMany({
      where: { id: { in: [OWNER_LISTING_ID, OTHER_LISTING_ID] } },
    });
    await prisma.user.deleteMany({
      where: {
        id: { in: [OWNER_ID, OTHER_SUPPLIER_ID, REQUESTER_ID, ADMIN_ID] },
      },
    });
    await prisma.district.deleteMany({ where: { id: DISTRICT_ID } });
    await prisma.regency.deleteMany({ where: { id: REGENCY_ID } });
    await disconnectTestPrisma();
  });

  it("returns oldest-first snapshot fields without requester WhatsApp or account identifiers", async () => {
    const result = await getSupplierFreeRequestsForListing(
      { userId: OWNER_ID, role: "pemasok" },
      OWNER_LISTING_ID,
    );

    expect(result.map((request) => request.id)).toEqual([
      REQUEST_IDS[0],
      REQUEST_IDS[1],
    ]);
    expect(result[0]).toMatchObject({
      requester: {
        name: "Requester First Snapshot",
        type: "umkm",
        regencyName: "Kabupaten Snapshot",
        districtName: "Kecamatan Snapshot",
        verificationLabel: "Peminta belum diverifikasi",
      },
      quantity: 2,
      unit: "karung-snapshot",
      note: "Catatan snapshot",
      submittedAt: "2026-12-10T00:00:00.000Z",
      status: "pending",
    });
    expect(result[1]?.status).toBe("approved");

    const serialized = JSON.stringify(result);
    expect(serialized).not.toContain("6281234567890");
    expect(serialized).not.toContain("requesterUserId");
    expect(serialized).not.toContain("supplierUserId");
    expect(serialized).not.toContain("Current Requester Account Name");
  });

  it("returns the same not-found contract for a missing listing and another supplier's listing", async () => {
    const readAsOtherSupplier = async (listingId: string) => {
      try {
        await getSupplierFreeRequestsForListing(
          { userId: OTHER_SUPPLIER_ID, role: "pemasok" },
          listingId,
        );
      } catch (error) {
        if (!(error instanceof DomainError)) {
          throw error;
        }
        return {
          code: error.code,
          httpStatus: error.httpStatus,
          safeMessage: error.safeMessage,
        };
      }
      throw new Error("Expected supplier listing read to be denied");
    };

    const [notOwner, missing] = await Promise.all([
      readAsOtherSupplier(OWNER_LISTING_ID),
      readAsOtherSupplier(randomUUID()),
    ]);

    expect(notOwner).toEqual(missing);
    expect(notOwner).toEqual({
      code: "NOT_FOUND",
      httpStatus: 404,
      safeMessage: "Permintaan tidak ditemukan.",
    });
  });

  it.each([
    { userId: REQUESTER_ID, role: "peminta" as const },
    { userId: ADMIN_ID, role: "admin" as const },
  ])("denies $role from the supplier read model", async (actor) => {
    await expect(
      getSupplierFreeRequestsForListing(actor, OWNER_LISTING_ID),
    ).rejects.toMatchObject({ code: "FORBIDDEN", httpStatus: 403 });
  });

  it("rejects unauthenticated and malformed listing identifiers", async () => {
    await expect(
      getSupplierFreeRequestsForListing(
        { userId: "", role: "pemasok" },
        OWNER_LISTING_ID,
      ),
    ).rejects.toMatchObject({ code: "UNAUTHENTICATED", httpStatus: 401 });

    await expect(
      getSupplierFreeRequestsForListing(
        { userId: OWNER_ID, role: "pemasok" },
        "not-a-uuid",
      ),
    ).rejects.toMatchObject({ code: "NOT_FOUND", httpStatus: 404 });
  });
});
