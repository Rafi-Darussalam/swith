import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { DomainError } from "@/lib/errors";

import {
  disconnectTestPrisma,
  getTestPrisma,
} from "../../../../test/helpers/db";
import { freeRequestService } from "..";

const RUN_TAG = randomUUID().slice(0, 8);
const SUPPLIER_USER_ID = `reject-sup-${RUN_TAG}`;
const REQUESTER_USER_IDS = [
  `reject-req-${RUN_TAG}-0`,
  `reject-req-${RUN_TAG}-1`,
  `reject-req-${RUN_TAG}-2`,
];
const REGENCY_ID = `rr-${RUN_TAG}`;
const DISTRICT_ID = `rd-${RUN_TAG}`;
const LISTING_IDS: string[] = [];

const createFreeListing = async (stockQuantity: number) => {
  const prisma = getTestPrisma();
  const listing = await prisma.listing.create({
    data: {
      supplierUserId: SUPPLIER_USER_ID,
      category: "barang_berlebih",
      listingType: "free",
      title: "Rejection integration fixture",
      description:
        "Fixture untuk pengujian penolakan permintaan barang gratis.",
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
      listingTitleSnapshot: "Rejection integration fixture",
      listingUnitSnapshot: "pcs",
      requesterNameSnapshot: "Integration Requester",
      requesterTypeSnapshot: "umkm",
      requesterRegencyNameSnapshot: `Rejection Regency ${RUN_TAG}`,
      requesterDistrictNameSnapshot: `Rejection District ${RUN_TAG}`,
      requesterWhatsappSnapshot: "6281234567890",
      status: "pending",
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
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

const cancelPendingRequestAsRequester = async (input: {
  listingId: string;
  freeRequestId: string;
  requesterUserId: string;
}) => {
  const prisma = getTestPrisma();

  return await prisma.$transaction(async (tx) => {
    // This test-only transaction models the requester cancellation lock
    // contract; no production requester-cancellation operation exists here.
    await tx.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "listings"
      WHERE "id" = ${input.listingId}::uuid
      FOR UPDATE
    `;

    const lockedRequest = await tx.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "free_requests"
      WHERE "id" = ${input.freeRequestId}::uuid
      FOR UPDATE
    `;

    if (lockedRequest.length === 0) return false;

    const cancelledAt = new Date();
    const updated = await tx.freeRequest.updateMany({
      where: { id: input.freeRequestId, status: "pending" },
      data: { status: "cancelled", cancelledAt, updatedAt: cancelledAt },
    });

    if (updated.count !== 1) return false;

    await tx.freeRequestStatusHistory.create({
      data: {
        freeRequestId: input.freeRequestId,
        actorType: "requester",
        actorUserId: input.requesterUserId,
        fromStatus: "pending",
        toStatus: "cancelled",
        createdAt: cancelledAt,
      },
    });

    return true;
  });
};

describe("Free Request rejection (integration, US502 Stage 3)", () => {
  beforeAll(async () => {
    const prisma = getTestPrisma();

    await prisma.regency.create({
      data: {
        id: REGENCY_ID,
        name: `Rejection Regency ${RUN_TAG}`,
        districts: {
          create: {
            id: DISTRICT_ID,
            name: `Rejection District ${RUN_TAG}`,
          },
        },
      },
    });

    await prisma.user.createMany({
      data: [
        {
          id: SUPPLIER_USER_ID,
          name: "Rejection Supplier",
          email: `reject-supplier-${RUN_TAG}@example.test`,
          role: "pemasok",
        },
        ...REQUESTER_USER_IDS.map((id, index) => ({
          id,
          name: `Rejection Requester ${index + 1}`,
          email: `reject-requester-${RUN_TAG}-${index}@example.test`,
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

  it("rejects without reason and leaves stock unchanged", async () => {
    const prisma = getTestPrisma();
    const listing = await createFreeListing(5);
    const request = await createPendingRequest(
      listing.id,
      REQUESTER_USER_IDS[0]!,
      2,
    );

    const result = await freeRequestService.rejectFreeRequest(
      { userId: SUPPLIER_USER_ID, role: "pemasok" },
      request.id,
      "integration-reject-no-reason",
    );

    const [updatedListing, updatedRequest, histories] = await Promise.all([
      prisma.listing.findUniqueOrThrow({ where: { id: listing.id } }),
      prisma.freeRequest.findUniqueOrThrow({ where: { id: request.id } }),
      prisma.freeRequestStatusHistory.findMany({
        where: { freeRequestId: request.id, toStatus: "rejected" },
      }),
    ]);

    expect(result).toMatchObject({ id: request.id, status: "rejected" });
    expect(updatedRequest).toMatchObject({
      status: "rejected",
      rejectionReason: null,
      decidedAt: expect.any(Date),
    });
    expect(updatedListing).toMatchObject({
      stockQuantity: listing.stockQuantity,
      version: listing.version,
      status: "active",
    });
    expect(histories).toHaveLength(1);
    expect(histories[0]).toMatchObject({
      actorType: "supplier",
      actorUserId: SUPPLIER_USER_ID,
      fromStatus: "pending",
      toStatus: "rejected",
    });
  });

  it("trims and persists a valid reason as plain text", async () => {
    const prisma = getTestPrisma();
    const listing = await createFreeListing(4);
    const request = await createPendingRequest(
      listing.id,
      REQUESTER_USER_IDS[1]!,
      1,
    );
    const literalReason =
      "<b>Perlu konfirmasi</b> https://example.test/details";

    await freeRequestService.rejectFreeRequest(
      { userId: SUPPLIER_USER_ID, role: "pemasok" },
      request.id,
      "integration-reject-reason",
      `  ${literalReason}  `,
    );

    const updatedRequest = await prisma.freeRequest.findUniqueOrThrow({
      where: { id: request.id },
    });

    expect(updatedRequest.rejectionReason).toBe(literalReason);
  });

  it("serializes double rejection and writes one history row", async () => {
    const prisma = getTestPrisma();
    const listing = await createFreeListing(6);
    const request = await createPendingRequest(
      listing.id,
      REQUESTER_USER_IDS[0]!,
      2,
    );

    const results = await Promise.allSettled([
      freeRequestService.rejectFreeRequest(
        { userId: SUPPLIER_USER_ID, role: "pemasok" },
        request.id,
        "integration-reject-double-a",
      ),
      freeRequestService.rejectFreeRequest(
        { userId: SUPPLIER_USER_ID, role: "pemasok" },
        request.id,
        "integration-reject-double-b",
      ),
    ]);

    expect(results.filter((item) => item.status === "fulfilled")).toHaveLength(
      1,
    );
    const rejectedResult = results.find((item) => item.status === "rejected");
    expect(rejectedResult?.status).toBe("rejected");
    if (rejectedResult?.status === "rejected") {
      expect(rejectedResult.reason).toBeInstanceOf(DomainError);
      expect(rejectedResult.reason.code).toBe("ALREADY_DECIDED");
    }

    const [historyCount, updatedListing] = await Promise.all([
      prisma.freeRequestStatusHistory.count({
        where: { freeRequestId: request.id, toStatus: "rejected" },
      }),
      prisma.listing.findUniqueOrThrow({ where: { id: listing.id } }),
    ]);

    expect(historyCount).toBe(1);
    expect(updatedListing.stockQuantity).toBe(listing.stockQuantity);
    expect(updatedListing.version).toBe(listing.version);
  });

  it("serializes rejection against approval", async () => {
    const prisma = getTestPrisma();
    const listing = await createFreeListing(8);
    const request = await createPendingRequest(
      listing.id,
      REQUESTER_USER_IDS[1]!,
      2,
    );

    const results = await Promise.allSettled([
      freeRequestService.rejectFreeRequest(
        { userId: SUPPLIER_USER_ID, role: "pemasok" },
        request.id,
        "integration-reject-approval-race",
      ),
      freeRequestService.approveFreeRequest(
        { userId: SUPPLIER_USER_ID, role: "pemasok" },
        request.id,
        "integration-approve-rejection-race",
      ),
    ]);

    expect(results.filter((item) => item.status === "fulfilled")).toHaveLength(
      1,
    );
    const failedResult = results.find((item) => item.status === "rejected");
    expect(failedResult?.status).toBe("rejected");
    if (failedResult?.status === "rejected") {
      expect(failedResult.reason).toBeInstanceOf(DomainError);
      expect(failedResult.reason.code).toBe("ALREADY_DECIDED");
    }

    const [updatedListing, updatedRequest, decisionHistoryCount] =
      await Promise.all([
        prisma.listing.findUniqueOrThrow({ where: { id: listing.id } }),
        prisma.freeRequest.findUniqueOrThrow({ where: { id: request.id } }),
        prisma.freeRequestStatusHistory.count({
          where: {
            freeRequestId: request.id,
            toStatus: { in: ["approved", "rejected"] },
          },
        }),
      ]);

    expect(["approved", "rejected"]).toContain(updatedRequest.status);
    expect(updatedListing.stockQuantity).toBe(
      listing.stockQuantity - (updatedRequest.status === "approved" ? 2 : 0),
    );
    expect(decisionHistoryCount).toBe(1);
  });

  it("serializes rejection against requester cancellation", async () => {
    const prisma = getTestPrisma();
    const listing = await createFreeListing(7);
    const requesterUserId = REQUESTER_USER_IDS[2]!;
    const request = await createPendingRequest(listing.id, requesterUserId, 2);

    const rejectionPromise = freeRequestService.rejectFreeRequest(
      { userId: SUPPLIER_USER_ID, role: "pemasok" },
      request.id,
      "integration-reject-cancel-race",
    );
    const cancellationPromise = cancelPendingRequestAsRequester({
      listingId: listing.id,
      freeRequestId: request.id,
      requesterUserId,
    });

    const [rejectionResults, cancellationWon] = await Promise.all([
      Promise.allSettled([rejectionPromise]),
      cancellationPromise,
    ]);
    const rejectionResult = rejectionResults[0];
    const rejectionWon = rejectionResult?.status === "fulfilled";

    expect(Number(rejectionWon) + Number(cancellationWon)).toBe(1);

    if (!rejectionWon) {
      expect(rejectionResult?.status).toBe("rejected");
      if (rejectionResult?.status === "rejected") {
        expect(rejectionResult.reason).toBeInstanceOf(DomainError);
        expect(rejectionResult.reason.code).toBe("ALREADY_DECIDED");
      }
    }

    const [updatedRequest, decisionHistoryCount, updatedListing] =
      await Promise.all([
        prisma.freeRequest.findUniqueOrThrow({ where: { id: request.id } }),
        prisma.freeRequestStatusHistory.count({
          where: {
            freeRequestId: request.id,
            toStatus: { in: ["cancelled", "rejected"] },
          },
        }),
        prisma.listing.findUniqueOrThrow({ where: { id: listing.id } }),
      ]);

    expect(["cancelled", "rejected"]).toContain(updatedRequest.status);
    expect(decisionHistoryCount).toBe(1);
    expect(updatedListing.stockQuantity).toBe(listing.stockQuantity);
    expect(updatedListing.version).toBe(listing.version);
  });
});
