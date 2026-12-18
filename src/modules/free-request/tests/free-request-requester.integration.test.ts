import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { DomainError } from "@/lib/errors";
import { hashIdentifier } from "@/lib/logger";
import { listingService } from "@/modules/listing/listing-service";

import {
  disconnectTestPrisma,
  getTestPrisma,
} from "../../../../test/helpers/db";
import { getRequesterFreeRequests } from "../free-request-read-service";
import { freeRequestService } from "../free-request-prisma-adapter";

const RUN_TAG = randomUUID().slice(0, 8);
const SUPPLIER_USER_ID = `us505-sup-${RUN_TAG}`;
const REQUESTER_A = `us505-req-a-${RUN_TAG}`;
const REQUESTER_B = `us505-req-b-${RUN_TAG}`;
const ADMIN_USER_ID = `us505-admin-${RUN_TAG}`;
const REGENCY_ID = `u5r-${RUN_TAG}`;
const DISTRICT_ID = `u5d-${RUN_TAG}`;
const LISTING_IDS: string[] = [];
const REQUESTER_IDS = [REQUESTER_A, REQUESTER_B];
const COOLDOWN_BUCKET_KEY = `free-request:create:user:${hashIdentifier(REQUESTER_A)}`;

const createFreeListing = async (
  stockQuantity = 8,
  title = "US505 test listing",
) => {
  const prisma = getTestPrisma();
  const listing = await prisma.listing.create({
    data: {
      supplierUserId: SUPPLIER_USER_ID,
      category: "barang_berlebih",
      listingType: "free",
      title,
      description: "Fixture untuk integration test backend US505.",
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
  quantity = 2,
  options: { expiresAt?: Date; createdAt?: Date } = {},
) => {
  const prisma = getTestPrisma();
  const createdAt = options.createdAt ?? new Date();
  const request = await prisma.freeRequest.create({
    data: {
      listingId,
      supplierUserId: SUPPLIER_USER_ID,
      requesterUserId,
      quantity,
      note: "Catatan integration",
      listingTitleSnapshot: "Snapshot judul permintaan",
      listingUnitSnapshot: "pcs",
      requesterNameSnapshot: "Snapshot Peminta",
      requesterTypeSnapshot: "umkm",
      requesterRegencyNameSnapshot: "Kota Bandung",
      requesterDistrictNameSnapshot: "Cicendo",
      requesterWhatsappSnapshot: "6281234567890",
      status: "pending",
      expiresAt:
        options.expiresAt ?? new Date(createdAt.getTime() + 14 * 86_400_000),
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

describe("Requester Free Requests (integration, US505 / PostgreSQL)", () => {
  beforeAll(async () => {
    const prisma = getTestPrisma();

    await prisma.regency.create({
      data: {
        id: REGENCY_ID,
        name: `US505 Regency ${RUN_TAG}`,
        districts: {
          create: {
            id: DISTRICT_ID,
            name: `US505 District ${RUN_TAG}`,
          },
        },
      },
    });

    await prisma.user.createMany({
      data: [
        {
          id: SUPPLIER_USER_ID,
          name: "US505 Supplier",
          email: `us505-supplier-${RUN_TAG}@example.test`,
          role: "pemasok",
        },
        {
          id: REQUESTER_A,
          name: "US505 Requester A",
          email: `us505-requester-a-${RUN_TAG}@example.test`,
          role: "peminta",
        },
        {
          id: REQUESTER_B,
          name: "US505 Requester B",
          email: `us505-requester-b-${RUN_TAG}@example.test`,
          role: "peminta",
        },
        {
          id: ADMIN_USER_ID,
          name: "US505 Admin",
          email: `us505-admin-${RUN_TAG}@example.test`,
          role: "admin",
        },
      ],
    });

    const supplierProfile = await prisma.supplierProfile.create({
      data: {
        userId: SUPPLIER_USER_ID,
        verificationStatus: "verified",
      },
    });
    const submission = await prisma.supplierProfileSubmission.create({
      data: {
        supplierProfileId: supplierProfile.id,
        submissionType: "initial",
        businessName: "CV US505 Test",
        businessType: "pabrik",
        regencyId: REGENCY_ID,
        districtId: DISTRICT_ID,
        whatsappNumber: "6281234567890",
        payoutChannel: "",
        payoutAccountNumber: "",
        payoutAccountHolder: "",
        status: "approved",
      },
    });
    await prisma.supplierProfile.update({
      where: { id: supplierProfile.id },
      data: { activeSubmissionId: submission.id },
    });

    await prisma.requesterProfile.createMany({
      data: REQUESTER_IDS.map((userId, index) => ({
        userId,
        name: `UMKM US505 ${index + 1}`,
        requesterType: "umkm",
        regencyId: REGENCY_ID,
        districtId: DISTRICT_ID,
        whatsappNumber: "6281234567891",
      })),
    });

    await prisma.rateLimitBucket.deleteMany({
      where: { bucketKey: COOLDOWN_BUCKET_KEY },
    });
  });

  afterAll(async () => {
    const prisma = getTestPrisma();

    await prisma.notification.deleteMany({
      where: {
        OR: [
          { recipientUserId: { in: [SUPPLIER_USER_ID, ...REQUESTER_IDS] } },
          { entityId: { in: LISTING_IDS } },
        ],
      },
    });
    await prisma.rateLimitBucket.deleteMany({
      where: { bucketKey: COOLDOWN_BUCKET_KEY },
    });
    await prisma.freeRequestStatusHistory.deleteMany({
      where: { freeRequest: { supplierUserId: SUPPLIER_USER_ID } },
    });
    await prisma.freeRequest.deleteMany({
      where: { supplierUserId: SUPPLIER_USER_ID },
    });
    await prisma.listing.deleteMany({ where: { id: { in: LISTING_IDS } } });
    await prisma.supplierProfile.updateMany({
      where: { userId: SUPPLIER_USER_ID },
      data: { activeSubmissionId: null },
    });
    await prisma.user.deleteMany({
      where: {
        id: { in: [SUPPLIER_USER_ID, ...REQUESTER_IDS, ADMIN_USER_ID] },
      },
    });
    await prisma.district.deleteMany({ where: { id: DISTRICT_ID } });
    await prisma.regency.deleteMany({ where: { id: REGENCY_ID } });
    await disconnectTestPrisma();
  });

  it("returns only the authenticated requester's rows and hides another owner's request on cancellation", async () => {
    const listing = await createFreeListing();
    const ownRequest = await createPendingRequest(listing.id, REQUESTER_A, 1);
    const otherRequest = await createPendingRequest(listing.id, REQUESTER_B, 1);

    const result = await getRequesterFreeRequests({
      userId: REQUESTER_A,
      role: "peminta",
    });

    expect(result.map((item) => item.id)).toContain(ownRequest.id);
    expect(result.map((item) => item.id)).not.toContain(otherRequest.id);

    await expect(
      freeRequestService.cancelFreeRequest(
        { userId: REQUESTER_A, role: "peminta" },
        otherRequest.id,
        "integration-us505-owner-mismatch",
      ),
    ).rejects.toMatchObject({ code: "NOT_FOUND", httpStatus: 404 });

    const unchanged = await getTestPrisma().freeRequest.findUniqueOrThrow({
      where: { id: otherRequest.id },
    });
    expect(unchanged.status).toBe("pending");
  });

  it("reconciles expiry on read and persists exactly one system history and notification", async () => {
    const prisma = getTestPrisma();
    const listing = await createFreeListing();
    const oldCreatedAt = new Date(Date.now() - 15 * 86_400_000);
    const request = await createPendingRequest(listing.id, REQUESTER_A, 2, {
      createdAt: oldCreatedAt,
      expiresAt: new Date(Date.now() - 1_000),
    });

    const firstRead = await getRequesterFreeRequests({
      userId: REQUESTER_A,
      role: "peminta",
    });
    const firstResult = firstRead.find((item) => item.id === request.id);

    expect(firstResult?.status).toBe("expired");

    const [persisted, historyCount, notificationCount, supplierInboxCount] =
      await Promise.all([
        prisma.freeRequest.findUniqueOrThrow({ where: { id: request.id } }),
        prisma.freeRequestStatusHistory.count({
          where: { freeRequestId: request.id, toStatus: "expired" },
        }),
        prisma.notification.count({
          where: {
            entityType: "free_request",
            entityId: request.id,
            category: "free_request_expired",
          },
        }),
        prisma.notification.count({
          where: {
            recipientUserId: SUPPLIER_USER_ID,
            entityType: "free_request",
            entityId: request.id,
          },
        }),
      ]);

    expect(persisted).toMatchObject({
      status: "expired",
      decidedAt: expect.any(Date),
    });
    expect(historyCount).toBe(1);
    expect(notificationCount).toBe(1);
    expect(supplierInboxCount).toBe(0);

    const history = await prisma.freeRequestStatusHistory.findFirstOrThrow({
      where: { freeRequestId: request.id, toStatus: "expired" },
    });
    expect(history).toMatchObject({
      actorType: "system",
      actorUserId: null,
      fromStatus: "pending",
      toStatus: "expired",
      systemReason: "request_expired",
    });

    await getRequesterFreeRequests({ userId: REQUESTER_A, role: "peminta" });
    expect(
      await prisma.freeRequestStatusHistory.count({
        where: { freeRequestId: request.id, toStatus: "expired" },
      }),
    ).toBe(1);
    expect(
      await prisma.notification.count({
        where: {
          entityType: "free_request",
          entityId: request.id,
          category: "free_request_expired",
        },
      }),
    ).toBe(1);
  });

  it("cancels only the requester's pending request, keeps stock unchanged, and activates the US501 cooldown", async () => {
    const prisma = getTestPrisma();
    const listing = await createFreeListing(6, "US505 cooldown listing");
    const request = await createPendingRequest(listing.id, REQUESTER_A, 2);

    const result = await freeRequestService.cancelFreeRequest(
      { userId: REQUESTER_A, role: "peminta" },
      request.id,
      "integration-us505-cancel-success",
    );

    const [persisted, stock, histories, notifications] = await Promise.all([
      prisma.freeRequest.findUniqueOrThrow({ where: { id: request.id } }),
      prisma.listing.findUniqueOrThrow({ where: { id: listing.id } }),
      prisma.freeRequestStatusHistory.findMany({
        where: { freeRequestId: request.id, toStatus: "cancelled" },
      }),
      prisma.notification.count({
        where: { entityType: "free_request", entityId: request.id },
      }),
    ]);

    expect(result).toMatchObject({
      id: request.id,
      listingId: listing.id,
      status: "cancelled",
      cancelledAt: expect.any(String),
    });
    expect(persisted).toMatchObject({
      status: "cancelled",
      cancelledAt: expect.any(Date),
      updatedAt: expect.any(Date),
    });
    expect(stock.stockQuantity).toBe(6);
    expect(histories).toHaveLength(1);
    expect(histories[0]).toMatchObject({
      actorType: "requester",
      actorUserId: REQUESTER_A,
      fromStatus: "pending",
      toStatus: "cancelled",
    });
    expect(notifications).toBe(0);

    await expect(
      freeRequestService.createFreeRequest(
        { userId: REQUESTER_A, role: "peminta" },
        { listingId: listing.id, quantity: 1 },
        "integration-us505-cooldown-check",
      ),
    ).rejects.toMatchObject({
      code: "COOLDOWN_ACTIVE",
      httpStatus: 429,
    });
  });

  it("serializes two concurrent requester cancellations into one terminal transition", async () => {
    const prisma = getTestPrisma();
    const listing = await createFreeListing();
    const request = await createPendingRequest(listing.id, REQUESTER_A);

    const results = await Promise.allSettled([
      freeRequestService.cancelFreeRequest(
        { userId: REQUESTER_A, role: "peminta" },
        request.id,
        "integration-us505-cancel-race-a",
      ),
      freeRequestService.cancelFreeRequest(
        { userId: REQUESTER_A, role: "peminta" },
        request.id,
        "integration-us505-cancel-race-b",
      ),
    ]);

    expect(
      results.filter((result) => result.status === "fulfilled"),
    ).toHaveLength(1);
    const failure = results.find((result) => result.status === "rejected");
    expect(failure?.status).toBe("rejected");
    if (failure?.status === "rejected") {
      expect(failure.reason).toBeInstanceOf(DomainError);
      expect(failure.reason.code).toBe("ALREADY_DECIDED");
    }

    const [persisted, histories, stock] = await Promise.all([
      prisma.freeRequest.findUniqueOrThrow({ where: { id: request.id } }),
      prisma.freeRequestStatusHistory.count({
        where: { freeRequestId: request.id, toStatus: "cancelled" },
      }),
      prisma.listing.findUniqueOrThrow({ where: { id: listing.id } }),
    ]);

    expect(persisted.status).toBe("cancelled");
    expect(histories).toBe(1);
    expect(stock.stockQuantity).toBe(8);
  });

  it("serializes approval versus requester cancellation without duplicate history or false notifications", async () => {
    const prisma = getTestPrisma();
    const listing = await createFreeListing(5);
    const request = await createPendingRequest(listing.id, REQUESTER_A, 2);

    const results = await Promise.allSettled([
      freeRequestService.approveFreeRequest(
        { userId: SUPPLIER_USER_ID, role: "pemasok" },
        request.id,
        "integration-us505-approval-race",
      ),
      freeRequestService.cancelFreeRequest(
        { userId: REQUESTER_A, role: "peminta" },
        request.id,
        "integration-us505-cancel-approval-race",
      ),
    ]);

    expect(
      results.filter((result) => result.status === "fulfilled"),
    ).toHaveLength(1);
    const failure = results.find((result) => result.status === "rejected");
    expect(failure?.status).toBe("rejected");
    if (failure?.status === "rejected") {
      expect(failure.reason).toBeInstanceOf(DomainError);
      expect(failure.reason.code).toBe("ALREADY_DECIDED");
    }

    const [persisted, histories, stock, notifications] = await Promise.all([
      prisma.freeRequest.findUniqueOrThrow({ where: { id: request.id } }),
      prisma.freeRequestStatusHistory.findMany({
        where: {
          freeRequestId: request.id,
          toStatus: { in: ["approved", "cancelled"] },
        },
      }),
      prisma.listing.findUniqueOrThrow({ where: { id: listing.id } }),
      prisma.notification.findMany({
        where: { entityType: "free_request", entityId: request.id },
      }),
    ]);

    expect(histories).toHaveLength(1);
    if (persisted.status === "approved") {
      expect(stock.stockQuantity).toBe(3);
      expect(histories[0]?.toStatus).toBe("approved");
      expect(notifications).toHaveLength(1);
      expect(notifications[0]?.category).toBe("free_request_approved");
    } else {
      expect(persisted.status).toBe("cancelled");
      expect(stock.stockQuantity).toBe(5);
      expect(histories[0]?.toStatus).toBe("cancelled");
      expect(notifications).toHaveLength(0);
    }
  });

  it("serializes cancellation against runtime expiry without resurrecting pending state", async () => {
    const prisma = getTestPrisma();
    const listing = await createFreeListing(5);
    const request = await createPendingRequest(listing.id, REQUESTER_A, 1, {
      createdAt: new Date(Date.now() - 15 * 86_400_000),
      expiresAt: new Date(Date.now() - 1_000),
    });

    const [cancelResult, readResult] = await Promise.allSettled([
      freeRequestService.cancelFreeRequest(
        { userId: REQUESTER_A, role: "peminta" },
        request.id,
        "integration-us505-expiry-cancel-race",
      ),
      getRequesterFreeRequests({ userId: REQUESTER_A, role: "peminta" }),
    ]);

    expect(readResult.status).toBe("fulfilled");
    if (cancelResult.status === "rejected") {
      expect(cancelResult.reason).toBeInstanceOf(DomainError);
      expect(["EXPIRED", "ALREADY_DECIDED"]).toContain(
        cancelResult.reason.code,
      );
    }

    const [persisted, histories, notifications] = await Promise.all([
      prisma.freeRequest.findUniqueOrThrow({ where: { id: request.id } }),
      prisma.freeRequestStatusHistory.count({
        where: { freeRequestId: request.id, toStatus: "expired" },
      }),
      prisma.notification.count({
        where: {
          entityType: "free_request",
          entityId: request.id,
          category: "free_request_expired",
        },
      }),
    ]);

    expect(persisted.status).toBe("expired");
    expect(histories).toBe(1);
    expect(notifications).toBe(1);
  });

  it("keeps requester cancellation consistent with concurrent listing closure", async () => {
    const prisma = getTestPrisma();
    const listing = await createFreeListing(5);
    const request = await createPendingRequest(listing.id, REQUESTER_A, 2);

    const results = await Promise.allSettled([
      freeRequestService.cancelFreeRequest(
        { userId: REQUESTER_A, role: "peminta" },
        request.id,
        "integration-us505-listing-close-race",
      ),
      listingService.closeListing(
        { userId: SUPPLIER_USER_ID, role: "pemasok" },
        listing.id,
        "integration-us505-listing-close",
      ),
    ]);

    const closureResult = results[1];
    expect(closureResult?.status).toBe("fulfilled");
    const cancellationResult = results[0];
    if (cancellationResult?.status === "rejected") {
      expect(cancellationResult.reason).toBeInstanceOf(DomainError);
      expect(cancellationResult.reason.code).toBe("ALREADY_DECIDED");
    }
    const [persisted, listingState, histories] = await Promise.all([
      prisma.freeRequest.findUniqueOrThrow({ where: { id: request.id } }),
      prisma.listing.findUniqueOrThrow({ where: { id: listing.id } }),
      prisma.freeRequestStatusHistory.findMany({
        where: {
          freeRequestId: request.id,
          toStatus: { in: ["cancelled", "rejected"] },
        },
      }),
    ]);

    expect(listingState.status).toBe("closed");
    expect(persisted.status).not.toBe("pending");
    expect(histories).toHaveLength(1);
    expect(["cancelled", "rejected"]).toContain(persisted.status);
  });
});
