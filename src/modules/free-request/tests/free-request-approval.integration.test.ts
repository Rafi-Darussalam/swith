import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { DomainError } from "@/lib/errors";

import {
  disconnectTestPrisma,
  getTestPrisma,
} from "../../../../test/helpers/db";
import { freeRequestService } from "..";

const RUN_TAG = randomUUID().slice(0, 8);
const SUPPLIER_USER_ID = `approve-sup-${RUN_TAG}`;
const REQUESTER_A = `approve-req-${RUN_TAG}-0`;
const REQUESTER_B = `approve-req-${RUN_TAG}-1`;
const REQUESTER_C = `approve-req-${RUN_TAG}-2`;
const REQUESTER_USER_IDS = [REQUESTER_A, REQUESTER_B, REQUESTER_C];
const REGENCY_ID = `ar-${RUN_TAG}`;
const DISTRICT_ID = `ad-${RUN_TAG}`;
const LISTING_IDS: string[] = [];

const createFreeListing = async (stockQuantity: number) => {
  const prisma = getTestPrisma();
  const listing = await prisma.listing.create({
    data: {
      supplierUserId: SUPPLIER_USER_ID,
      category: "barang_berlebih",
      listingType: "free",
      title: "Approval integration fixture",
      description: "Fixture untuk pengujian persetujuan permintaan gratis.",
      stockQuantity,
      unit: "pcs",
      pricePerUnit: null,
      regencyId: REGENCY_ID,
      districtId: DISTRICT_ID,
      status: "active",
    },
  });
  LISTING_IDS.push(listing.id);
  return listing;
};

const createPendingRequest = async (
  listingId: string,
  requesterUserId: string,
  quantity: number,
  expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000),
) => {
  const prisma = getTestPrisma();
  const createdAt = new Date(Date.now() - 60 * 1000);
  const request = await prisma.freeRequest.create({
    data: {
      listingId,
      supplierUserId: SUPPLIER_USER_ID,
      requesterUserId,
      quantity,
      note: null,
      listingTitleSnapshot: "Approval integration fixture",
      listingUnitSnapshot: "pcs",
      requesterNameSnapshot: "Integration Requester",
      requesterTypeSnapshot: "umkm",
      requesterRegencyNameSnapshot: `Approval Regency ${RUN_TAG}`,
      requesterDistrictNameSnapshot: `Approval District ${RUN_TAG}`,
      requesterWhatsappSnapshot: "6281234567890",
      status: "pending",
      expiresAt,
      createdAt,
      updatedAt: createdAt,
    },
  });

  await prisma.freeRequestStatusHistory.create({
    data: {
      freeRequestId: request.id,
      actorType: "requester",
      actorUserId: requesterUserId,
      fromStatus: null,
      toStatus: "pending",
      createdAt,
    },
  });

  return request;
};

describe("Free Request approval (integration, US502)", () => {
  beforeAll(async () => {
    const prisma = getTestPrisma();

    await prisma.regency.create({
      data: {
        id: REGENCY_ID,
        name: `Approval Regency ${RUN_TAG}`,
        districts: {
          create: {
            id: DISTRICT_ID,
            name: `Approval District ${RUN_TAG}`,
          },
        },
      },
    });

    await prisma.user.createMany({
      data: [
        {
          id: SUPPLIER_USER_ID,
          name: "Approval Supplier",
          email: `approve-supplier-${RUN_TAG}@example.test`,
          role: "pemasok",
        },
        ...REQUESTER_USER_IDS.map((id, index) => ({
          id,
          name: `Approval Requester ${index + 1}`,
          email: `approve-requester-${RUN_TAG}-${index}@example.test`,
          role: "peminta" as const,
        })),
      ],
    });
  });

  afterAll(async () => {
    const prisma = getTestPrisma();

    await prisma.freeRequestStatusHistory.deleteMany({
      where: { freeRequest: { supplierUserId: SUPPLIER_USER_ID } },
    });
    await prisma.notification.deleteMany({
      where: { recipientUserId: { in: REQUESTER_USER_IDS } },
    });
    await prisma.freeRequest.deleteMany({
      where: { supplierUserId: SUPPLIER_USER_ID },
    });
    await prisma.listing.deleteMany({ where: { id: { in: LISTING_IDS } } });
    await prisma.user.deleteMany({
      where: { id: { in: [SUPPLIER_USER_ID, ...REQUESTER_USER_IDS] } },
    });
    await prisma.district.deleteMany({ where: { id: DISTRICT_ID } });
    await prisma.regency.deleteMany({ where: { id: REGENCY_ID } });
    await disconnectTestPrisma();
  });

  it("approves and marks a zero-stock listing", async () => {
    const prisma = getTestPrisma();
    const listing = await createFreeListing(3);
    const request = await createPendingRequest(listing.id, REQUESTER_A, 3);

    const result = await freeRequestService.approveFreeRequest(
      { userId: SUPPLIER_USER_ID, role: "pemasok" },
      request.id,
      "integration-approve-1",
    );

    const [updatedListing, updatedRequest, histories] = await Promise.all([
      prisma.listing.findUniqueOrThrow({ where: { id: listing.id } }),
      prisma.freeRequest.findUniqueOrThrow({ where: { id: request.id } }),
      prisma.freeRequestStatusHistory.findMany({
        where: { freeRequestId: request.id, toStatus: "approved" },
      }),
    ]);

    expect(result).toMatchObject({ id: request.id, status: "approved" });
    expect(updatedListing).toMatchObject({
      stockQuantity: 0,
      status: "out_of_stock",
      version: listing.version + 1,
    });
    expect(updatedRequest).toMatchObject({
      status: "approved",
      decidedAt: expect.any(Date),
    });
    expect(histories).toHaveLength(1);
    expect(histories[0]).toMatchObject({
      actorType: "supplier",
      actorUserId: SUPPLIER_USER_ID,
      fromStatus: "pending",
      toStatus: "approved",
    });
    const notifications = await prisma.notification.findMany({
      where: {
        recipientUserId: REQUESTER_A,
        entityType: "free_request",
        entityId: request.id,
      },
    });
    expect(notifications).toHaveLength(1);
    expect(notifications[0]).toMatchObject({
      category: "free_request_approved",
      dedupKey: `free_request:${request.id}:approved`,
      aggregatedCount: 1,
    });
    expect(notifications[0]?.body).not.toContain("6281234567890");
  });

  it("serializes duplicate approvals and writes one history row", async () => {
    const prisma = getTestPrisma();
    const listing = await createFreeListing(8);
    const request = await createPendingRequest(listing.id, REQUESTER_A, 2);

    const results = await Promise.allSettled([
      freeRequestService.approveFreeRequest(
        { userId: SUPPLIER_USER_ID, role: "pemasok" },
        request.id,
        "integration-approve-race-a",
      ),
      freeRequestService.approveFreeRequest(
        { userId: SUPPLIER_USER_ID, role: "pemasok" },
        request.id,
        "integration-approve-race-b",
      ),
    ]);

    expect(results.filter((item) => item.status === "fulfilled")).toHaveLength(
      1,
    );
    const rejected = results.find((item) => item.status === "rejected");
    expect(rejected?.status).toBe("rejected");
    if (rejected?.status === "rejected") {
      expect(rejected.reason).toBeInstanceOf(DomainError);
      expect(rejected.reason.code).toBe("ALREADY_DECIDED");
    }

    const [updatedListing, histories] = await Promise.all([
      prisma.listing.findUniqueOrThrow({ where: { id: listing.id } }),
      prisma.freeRequestStatusHistory.count({
        where: { freeRequestId: request.id, toStatus: "approved" },
      }),
    ]);

    expect(updatedListing.stockQuantity).toBe(6);
    expect(histories).toBe(1);
    const notificationCount = await prisma.notification.count({
      where: {
        recipientUserId: REQUESTER_A,
        entityType: "free_request",
        entityId: request.id,
        category: "free_request_approved",
      },
    });
    expect(notificationCount).toBe(1);
  });

  it("prevents concurrent approvals from overselling stock", async () => {
    const prisma = getTestPrisma();
    const listing = await createFreeListing(3);
    const first = await createPendingRequest(listing.id, REQUESTER_A, 2);
    const second = await createPendingRequest(listing.id, REQUESTER_B, 2);

    const results = await Promise.allSettled([
      freeRequestService.approveFreeRequest(
        { userId: SUPPLIER_USER_ID, role: "pemasok" },
        first.id,
        "integration-approve-stock-a",
      ),
      freeRequestService.approveFreeRequest(
        { userId: SUPPLIER_USER_ID, role: "pemasok" },
        second.id,
        "integration-approve-stock-b",
      ),
    ]);

    expect(results.filter((item) => item.status === "fulfilled")).toHaveLength(
      1,
    );
    const rejected = results.find((item) => item.status === "rejected");
    expect(rejected?.status).toBe("rejected");
    if (rejected?.status === "rejected") {
      expect(rejected.reason).toBeInstanceOf(DomainError);
      expect(rejected.reason.code).toBe("STOCK_INSUFFICIENT");
    }

    const [updatedListing, requests, approvedHistoryCount] = await Promise.all([
      prisma.listing.findUniqueOrThrow({ where: { id: listing.id } }),
      prisma.freeRequest.findMany({
        where: { id: { in: [first.id, second.id] } },
      }),
      prisma.freeRequestStatusHistory.count({
        where: {
          freeRequestId: { in: [first.id, second.id] },
          toStatus: "approved",
        },
      }),
    ]);

    expect(updatedListing.stockQuantity).toBe(1);
    expect(updatedListing.status).toBe("active");
    expect(updatedListing.version).toBe(listing.version + 1);
    expect(requests.filter((item) => item.status === "approved")).toHaveLength(
      1,
    );
    expect(approvedHistoryCount).toBe(1);
  });

  it("commits expiry and system history without changing stock", async () => {
    const prisma = getTestPrisma();
    const listing = await createFreeListing(4);
    const request = await createPendingRequest(
      listing.id,
      REQUESTER_C,
      2,
      new Date(Date.now() - 1000),
    );

    await expect(
      freeRequestService.approveFreeRequest(
        { userId: SUPPLIER_USER_ID, role: "pemasok" },
        request.id,
        "integration-approve-expired",
      ),
    ).rejects.toMatchObject({ code: "EXPIRED" });

    const [updatedListing, updatedRequest, history] = await Promise.all([
      prisma.listing.findUniqueOrThrow({ where: { id: listing.id } }),
      prisma.freeRequest.findUniqueOrThrow({ where: { id: request.id } }),
      prisma.freeRequestStatusHistory.findFirst({
        where: { freeRequestId: request.id, toStatus: "expired" },
      }),
    ]);

    expect(updatedListing.stockQuantity).toBe(4);
    expect(updatedRequest).toMatchObject({
      status: "expired",
      decidedAt: expect.any(Date),
    });
    expect(history).toMatchObject({
      actorType: "system",
      actorUserId: null,
      fromStatus: "pending",
      toStatus: "expired",
      systemReason: "request_expired",
    });
    const notifications = await prisma.notification.findMany({
      where: {
        recipientUserId: REQUESTER_C,
        entityType: "free_request",
        entityId: request.id,
      },
    });
    expect(notifications).toHaveLength(1);
    expect(notifications[0]).toMatchObject({
      category: "free_request_expired",
      dedupKey: `free_request:${request.id}:expired`,
    });
  });
});
