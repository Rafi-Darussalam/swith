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
    const notifications = await prisma.notification.findMany({
      where: {
        recipientUserId: REQUESTER_USER_IDS[0]!,
        entityType: "free_request",
        entityId: request.id,
      },
    });
    expect(notifications).toHaveLength(1);
    expect(notifications[0]).toMatchObject({
      category: "free_request_rejected",
      dedupKey: `free_request:${request.id}:rejected`,
      aggregatedCount: 1,
    });
    expect(notifications[0]?.body).not.toContain("6281234567890");
  });


  it("expires an overdue request and notifies its requester before returning EXPIRED", async () => {
    const prisma = getTestPrisma();
    const listing = await createFreeListing(4);
    const request = await createPendingRequest(
      listing.id,
      REQUESTER_USER_IDS[2]!,
      1,
    );
    const expiredAt = new Date(Date.now() - 1_000);

    await prisma.freeRequest.update({
      where: { id: request.id },
      data: { expiresAt: expiredAt },
    });

    await expect(
      freeRequestService.rejectFreeRequest(
        { userId: SUPPLIER_USER_ID, role: "pemasok" },
        request.id,
        "integration-reject-expired",
      ),
    ).rejects.toMatchObject({ code: "EXPIRED", httpStatus: 409 });

    const [updatedRequest, history, notifications] = await Promise.all([
      prisma.freeRequest.findUniqueOrThrow({ where: { id: request.id } }),
      prisma.freeRequestStatusHistory.findMany({
        where: { freeRequestId: request.id, toStatus: "expired" },
      }),
      prisma.notification.findMany({
        where: {
          recipientUserId: REQUESTER_USER_IDS[2]!,
          entityType: "free_request",
          entityId: request.id,
        },
      }),
    ]);

    expect(updatedRequest.status).toBe("expired");
    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({
      actorType: "system",
      actorUserId: null,
      fromStatus: "pending",
      toStatus: "expired",
      systemReason: "request_expired",
    });
    expect(notifications).toHaveLength(1);
    expect(notifications[0]).toMatchObject({
      category: "free_request_expired",
      dedupKey: `free_request:${request.id}:expired`,
    });
    expect(notifications[0]?.body).not.toContain("6281234567890");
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
      "<b>Perlu konfirmasi</b> 6281234567890 https://example.test/details";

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

    const notification = await prisma.notification.findFirstOrThrow({
      where: {
        recipientUserId: REQUESTER_USER_IDS[1]!,
        entityType: "free_request",
        entityId: request.id,
        category: "free_request_rejected",
      },
    });
    expect(notification.body).toBe(
      'Permintaan Anda untuk barang "Rejection integration fixture" telah ditolak.',
    );
    expect(notification.body).not.toContain(literalReason);
    expect(notification.body).not.toContain("6281234567890");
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
    const notificationCount = await prisma.notification.count({
      where: {
        recipientUserId: REQUESTER_USER_IDS[0]!,
        entityType: "free_request",
        entityId: request.id,
        category: "free_request_rejected",
      },
    });
    expect(notificationCount).toBe(1);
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
    const decisionNotifications = await prisma.notification.findMany({
      where: {
        recipientUserId: updatedRequest.requesterUserId,
        entityType: "free_request",
        entityId: request.id,
      },
    });
    expect(decisionNotifications).toHaveLength(1);
    expect(decisionNotifications[0]?.category).toBe(
      updatedRequest.status === "approved"
        ? "free_request_approved"
        : "free_request_rejected",
    );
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
    const cancellationRaceNotifications = await prisma.notification.findMany({
      where: {
        recipientUserId: requesterUserId,
        entityType: "free_request",
        entityId: request.id,
      },
    });
    expect(cancellationRaceNotifications).toHaveLength(
      updatedRequest.status === "rejected" ? 1 : 0,
    );
    if (updatedRequest.status === "rejected") {
      expect(cancellationRaceNotifications[0]?.category).toBe(
        "free_request_rejected",
      );
    }
  });
});
