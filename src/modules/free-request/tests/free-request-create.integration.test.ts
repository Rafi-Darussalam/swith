import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { DomainError } from "@/lib/errors";
import { hashIdentifier } from "@/lib/logger";

import {
  disconnectTestPrisma,
  getTestPrisma,
} from "../../../../test/helpers/db";
import { freeRequestService } from "..";

const RUN_TAG = randomUUID().slice(0, 8);
const REGENCY_ID = `fr-${RUN_TAG}`;
const DISTRICT_ID = `fd-${RUN_TAG}`;
const SUPPLIER_USER_ID = `fr-sup-${RUN_TAG}`;
const OTHER_SUPPLIER_USER_ID = `fr-other-sup-${RUN_TAG}`;
const REQUESTER_USER_IDS = Array.from(
  { length: 23 },
  (_, index) => `fr-req-${RUN_TAG}-${index}`,
);
const LISTING_ID = randomUUID();
const EXPIRY_LISTING_ID = randomUUID();
const COOLDOWN_LISTING_ID = randomUUID();
const TERMINAL_STATUS_LISTING_IDS = Array.from({ length: 3 }, () =>
  randomUUID(),
);
const PAIR_LISTING_ID = randomUUID();
const ACCOUNT_QUOTA_LISTING_IDS = Array.from({ length: 6 }, () => randomUUID());
const NOTIFICATION_LISTING_ID = randomUUID();
const NOTIFICATION_CONCURRENT_LISTING_ID = randomUUID();
const NOTIFICATION_ROLLBACK_LISTING_ID = randomUUID();
const SUPPLIER_SUBMISSION_ID = randomUUID();
const RATE_LIMIT_BUCKET_KEYS = REQUESTER_USER_IDS.map(
  (userId) => `free-request:create:user:${hashIdentifier(userId)}`,
);

const createFreeListing = async (
  listingId: string,
  title: string,
  stockQuantity = 3,
) => {
  const prisma = getTestPrisma();

  return await prisma.listing.create({
    data: {
      id: listingId,
      supplierUserId: SUPPLIER_USER_ID,
      category: "barang_berlebih",
      listingType: "free",
      title,
      description: "Barang gratis untuk pengujian permintaan.",
      stockQuantity,
      unit: "pcs",
      pricePerUnit: null,
      regencyId: REGENCY_ID,
      districtId: DISTRICT_ID,
      status: "active",
    },
  });
};

describe("Free Request creation (integration, US501)", () => {
  beforeAll(async () => {
    const prisma = getTestPrisma();

    await prisma.regency.create({
      data: {
        id: REGENCY_ID,
        name: `Free Request Regency ${RUN_TAG}`,
        districts: {
          create: {
            id: DISTRICT_ID,
            name: `Free Request District ${RUN_TAG}`,
          },
        },
      },
    });

    await prisma.user.createMany({
      data: [
        {
          id: SUPPLIER_USER_ID,
          name: "Free Request Supplier",
          email: `fr-supplier-${RUN_TAG}@example.test`,
          role: "pemasok",
        },
        {
          id: OTHER_SUPPLIER_USER_ID,
          name: "Unrelated Free Request Supplier",
          email: `fr-other-supplier-${RUN_TAG}@example.test`,
          role: "pemasok",
        },
        ...REQUESTER_USER_IDS.map((id, index) => ({
          id,
          name: `Requester ${index + 1}`,
          email: `fr-requester-${RUN_TAG}-${index}@example.test`,
          role: "peminta" as const,
        })),
      ],
    });

    const supplierProfile = await prisma.supplierProfile.create({
      data: {
        userId: SUPPLIER_USER_ID,
        verificationStatus: "verified",
      },
    });

    await prisma.supplierProfileSubmission.create({
      data: {
        id: SUPPLIER_SUBMISSION_ID,
        supplierProfileId: supplierProfile.id,
        submissionType: "initial",
        businessName: "CV Free Request Supplier",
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
      data: { activeSubmissionId: SUPPLIER_SUBMISSION_ID },
    });

    await prisma.requesterProfile.createMany({
      data: REQUESTER_USER_IDS.map((userId, index) => ({
        userId,
        name: `UMKM Requester ${index + 1}`,
        requesterType: "umkm",
        regencyId: REGENCY_ID,
        districtId: DISTRICT_ID,
        whatsappNumber: "6281234567890",
      })),
    });

    await createFreeListing(LISTING_ID, "Free request concurrent quota", 3);
    await createFreeListing(EXPIRY_LISTING_ID, "Free request expiry");
    await createFreeListing(COOLDOWN_LISTING_ID, "Free request cooldown");
    for (const [index, listingId] of TERMINAL_STATUS_LISTING_IDS.entries()) {
      await createFreeListing(
        listingId,
        `Free request terminal status ${index + 1}`,
      );
    }
    await createFreeListing(PAIR_LISTING_ID, "Free request pair race");
    for (const [index, listingId] of ACCOUNT_QUOTA_LISTING_IDS.entries()) {
      await createFreeListing(
        listingId,
        `Free request account quota ${index + 1}`,
      );
    }
    await createFreeListing(
      NOTIFICATION_LISTING_ID,
      "Free request notification aggregation",
    );
    await createFreeListing(
      NOTIFICATION_CONCURRENT_LISTING_ID,
      "Free request concurrent notification",
    );
    await createFreeListing(
      NOTIFICATION_ROLLBACK_LISTING_ID,
      "Free request notification rollback",
    );

    await prisma.rateLimitBucket.deleteMany({
      where: { bucketKey: { in: RATE_LIMIT_BUCKET_KEYS } },
    });
  });

  afterAll(async () => {
    const prisma = getTestPrisma();

    const listingIds = [
      LISTING_ID,
      EXPIRY_LISTING_ID,
      COOLDOWN_LISTING_ID,
      ...TERMINAL_STATUS_LISTING_IDS,
      PAIR_LISTING_ID,
      ...ACCOUNT_QUOTA_LISTING_IDS,
      NOTIFICATION_LISTING_ID,
      NOTIFICATION_CONCURRENT_LISTING_ID,
      NOTIFICATION_ROLLBACK_LISTING_ID,
    ];

    await prisma.notification.deleteMany({
      where: {
        recipientUserId: {
          in: [SUPPLIER_USER_ID, OTHER_SUPPLIER_USER_ID, ...REQUESTER_USER_IDS],
        },
      },
    });

    await prisma.freeRequestStatusHistory.deleteMany({
      where: {
        freeRequest: {
          supplierUserId: SUPPLIER_USER_ID,
        },
      },
    });

    await prisma.freeRequest.deleteMany({
      where: { supplierUserId: SUPPLIER_USER_ID },
    });

    await prisma.listing.deleteMany({
      where: { id: { in: listingIds } },
    });

    await prisma.rateLimitBucket.deleteMany({
      where: { bucketKey: { in: RATE_LIMIT_BUCKET_KEYS } },
    });

    await prisma.supplierProfile.updateMany({
      where: { userId: SUPPLIER_USER_ID },
      data: { activeSubmissionId: null },
    });

    await prisma.user.deleteMany({
      where: {
        id: {
          in: [SUPPLIER_USER_ID, OTHER_SUPPLIER_USER_ID, ...REQUESTER_USER_IDS],
        },
      },
    });

    await prisma.district.deleteMany({ where: { id: DISTRICT_ID } });
    await prisma.regency.deleteMany({ where: { id: REGENCY_ID } });

    await disconnectTestPrisma();
  });

  it("serializes concurrent listing quota checks and never decrements stock (SR-044, SR-047)", async () => {
    const results = await Promise.allSettled(
      REQUESTER_USER_IDS.slice(0, 21).map((userId, index) =>
        freeRequestService.createFreeRequest(
          { userId, role: "peminta" },
          { listingId: LISTING_ID, quantity: 1 },
          `fr-concurrent-${index}`,
        ),
      ),
    );

    const created = results.filter((result) => result.status === "fulfilled");
    const rejected = results.filter((result) => result.status === "rejected");

    expect(created).toHaveLength(20);
    expect(rejected).toHaveLength(1);

    const rejection = rejected[0];

    expect(rejection?.status).toBe("rejected");

    if (rejection?.status === "rejected") {
      expect(rejection.reason).toBeInstanceOf(DomainError);
      expect(rejection.reason.code).toBe("QUOTA_EXCEEDED");
    }

    const prisma = getTestPrisma();
    const [pendingCount, listing] = await Promise.all([
      prisma.freeRequest.count({
        where: { listingId: LISTING_ID, status: "pending" },
      }),
      prisma.listing.findUniqueOrThrow({ where: { id: LISTING_ID } }),
    ]);

    expect(pendingCount).toBe(20);
    expect(listing.stockQuantity).toBe(3);
    const incomingNotifications = await prisma.notification.findMany({
      where: {
        recipientUserId: SUPPLIER_USER_ID,
        category: "free_request_incoming",
        entityType: "listing",
        entityId: LISTING_ID,
        isRead: false,
      },
    });
    expect(incomingNotifications).toHaveLength(1);
    expect(incomingNotifications[0]?.aggregatedCount).toBe(20);
    expect(incomingNotifications[0]?.body).not.toContain("6281234567890");
    const unrelatedSupplierNotificationCount = await prisma.notification.count({
      where: {
        recipientUserId: OTHER_SUPPLIER_USER_ID,
        category: "free_request_incoming",
        entityId: LISTING_ID,
      },
    });
    expect(unrelatedSupplierNotificationCount).toBe(0);
  }, 90_000);

  it("allows one pending request for a requester/listing pair under concurrent submissions", async () => {
    const requesterUserId = REQUESTER_USER_IDS[3];

    if (requesterUserId === undefined) {
      throw new Error("Requester fixture is missing");
    }

    const results = await Promise.allSettled([
      freeRequestService.createFreeRequest(
        { userId: requesterUserId, role: "peminta" },
        { listingId: PAIR_LISTING_ID, quantity: 1 },
        "fr-pair-race-1",
      ),
      freeRequestService.createFreeRequest(
        { userId: requesterUserId, role: "peminta" },
        { listingId: PAIR_LISTING_ID, quantity: 1 },
        "fr-pair-race-2",
      ),
    ]);

    expect(
      results.filter((result) => result.status === "fulfilled"),
    ).toHaveLength(1);
    expect(
      results.filter((result) => result.status === "rejected"),
    ).toHaveLength(1);

    const prisma = getTestPrisma();
    const pendingCount = await prisma.freeRequest.count({
      where: {
        requesterUserId,
        listingId: PAIR_LISTING_ID,
        status: "pending",
      },
    });

    expect(pendingCount).toBe(1);
  });

  it("serializes the five-pending-request account quota across different listings", async () => {
    const requesterUserId = REQUESTER_USER_IDS[22];

    if (requesterUserId === undefined) {
      throw new Error("Requester fixture is missing");
    }

    const results = await Promise.allSettled(
      ACCOUNT_QUOTA_LISTING_IDS.map((listingId, index) =>
        freeRequestService.createFreeRequest(
          { userId: requesterUserId, role: "peminta" },
          { listingId, quantity: 1 },
          `fr-account-quota-${index}`,
        ),
      ),
    );

    const created = results.filter((result) => result.status === "fulfilled");
    const rejected = results.filter((result) => result.status === "rejected");

    expect(created).toHaveLength(5);
    expect(rejected).toHaveLength(1);

    const rejection = rejected[0];
    expect(rejection?.status).toBe("rejected");

    if (rejection?.status === "rejected") {
      expect(rejection.reason).toBeInstanceOf(DomainError);
      expect(rejection.reason.code).toBe("QUOTA_EXCEEDED");
    }

    const prisma = getTestPrisma();
    const pendingCount = await prisma.freeRequest.count({
      where: {
        requesterUserId,
        status: "pending",
      },
    });

    expect(pendingCount).toBe(5);
  }, 90_000);

  it("commits expiry transitions even when the replacement is blocked by requester quota", async () => {
    const prisma = getTestPrisma();
    const requesterUserId = REQUESTER_USER_IDS[21];

    if (requesterUserId === undefined) {
      throw new Error("Requester fixture is missing");
    }

    const now = new Date();
    const pendingCreatedAt = new Date(now.getTime() - 60 * 1000);
    const futureExpiry = new Date(now.getTime() + 13 * 24 * 60 * 60 * 1000);

    for (const [index, listingId] of ACCOUNT_QUOTA_LISTING_IDS.slice(
      0,
      5,
    ).entries()) {
      const existing = await prisma.freeRequest.create({
        data: {
          listingId,
          supplierUserId: SUPPLIER_USER_ID,
          requesterUserId,
          quantity: 1,
          note: null,
          listingTitleSnapshot: `Free request account quota ${index + 1}`,
          listingUnitSnapshot: "pcs",
          requesterNameSnapshot: `UMKM Requester 5`,
          requesterTypeSnapshot: "umkm",
          requesterRegencyNameSnapshot: `Free Request Regency ${RUN_TAG}`,
          requesterDistrictNameSnapshot: `Free Request District ${RUN_TAG}`,
          requesterWhatsappSnapshot: "6281234567890",
          status: "pending",
          expiresAt: futureExpiry,
          createdAt: pendingCreatedAt,
          updatedAt: pendingCreatedAt,
        },
      });

      await prisma.freeRequestStatusHistory.create({
        data: {
          freeRequestId: existing.id,
          actorType: "requester",
          actorUserId: requesterUserId,
          fromStatus: null,
          toStatus: "pending",
          createdAt: pendingCreatedAt,
        },
      });
    }

    const staleCreatedAt = new Date(now.getTime() - 15 * 24 * 60 * 60 * 1000);
    const staleRequest = await prisma.freeRequest.create({
      data: {
        listingId: EXPIRY_LISTING_ID,
        supplierUserId: SUPPLIER_USER_ID,
        requesterUserId,
        quantity: 1,
        note: null,
        listingTitleSnapshot: "Free request expiry",
        listingUnitSnapshot: "pcs",
        requesterNameSnapshot: "UMKM Requester 5",
        requesterTypeSnapshot: "umkm",
        requesterRegencyNameSnapshot: `Free Request Regency ${RUN_TAG}`,
        requesterDistrictNameSnapshot: `Free Request District ${RUN_TAG}`,
        requesterWhatsappSnapshot: "6281234567890",
        status: "pending",
        expiresAt: staleCreatedAt,
        createdAt: staleCreatedAt,
        updatedAt: staleCreatedAt,
      },
    });

    await prisma.freeRequestStatusHistory.create({
      data: {
        freeRequestId: staleRequest.id,
        actorType: "requester",
        actorUserId: requesterUserId,
        fromStatus: null,
        toStatus: "pending",
        createdAt: staleCreatedAt,
      },
    });

    await expect(
      freeRequestService.createFreeRequest(
        { userId: requesterUserId, role: "peminta" },
        { listingId: EXPIRY_LISTING_ID, quantity: 1 },
        "fr-expiry-then-quota-rejected",
      ),
    ).rejects.toMatchObject({ code: "QUOTA_EXCEEDED" });

    const [expired, expiryHistory] = await Promise.all([
      prisma.freeRequest.findUniqueOrThrow({
        where: { id: staleRequest.id },
      }),
      prisma.freeRequestStatusHistory.findFirst({
        where: {
          freeRequestId: staleRequest.id,
          toStatus: "expired",
        },
      }),
    ]);

    expect(expired.status).toBe("expired");
    expect(expired.decidedAt).not.toBeNull();
    expect(expiryHistory).toMatchObject({
      actorType: "system",
      actorUserId: null,
      fromStatus: "pending",
      toStatus: "expired",
      systemReason: "request_expired",
    });
    const expiryNotifications = await prisma.notification.findMany({
      where: {
        recipientUserId: requesterUserId,
        entityType: "free_request",
        entityId: staleRequest.id,
      },
    });
    expect(expiryNotifications).toHaveLength(1);
    expect(expiryNotifications[0]?.category).toBe("free_request_expired");
  });

  it("does not apply cancellation cooldown to rejected, expired, or supplier-cancelled requests", async () => {
    const prisma = getTestPrisma();
    const requesterUserId = REQUESTER_USER_IDS[6];

    if (requesterUserId === undefined) {
      throw new Error("Requester fixture is missing");
    }

    const terminalCases = [
      {
        listingId: TERMINAL_STATUS_LISTING_IDS[0],
        status: "rejected" as const,
      },
      { listingId: TERMINAL_STATUS_LISTING_IDS[1], status: "expired" as const },
      {
        listingId: TERMINAL_STATUS_LISTING_IDS[2],
        status: "cancelled_by_supplier" as const,
      },
    ];

    for (const [index, terminalCase] of terminalCases.entries()) {
      const createdAt = new Date(Date.now() - 60 * 1000);

      await prisma.freeRequest.create({
        data: {
          listingId: terminalCase.listingId,
          supplierUserId: SUPPLIER_USER_ID,
          requesterUserId,
          quantity: 1,
          note: null,
          listingTitleSnapshot: `Free request terminal status ${index + 1}`,
          listingUnitSnapshot: "pcs",
          requesterNameSnapshot: `UMKM Requester 7`,
          requesterTypeSnapshot: "umkm",
          requesterRegencyNameSnapshot: `Free Request Regency ${RUN_TAG}`,
          requesterDistrictNameSnapshot: `Free Request District ${RUN_TAG}`,
          requesterWhatsappSnapshot: "6281234567890",
          status: terminalCase.status,
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
          createdAt,
          updatedAt: createdAt,
        },
      });

      await expect(
        freeRequestService.createFreeRequest(
          { userId: requesterUserId, role: "peminta" },
          { listingId: terminalCase.listingId, quantity: 1 },
          `fr-terminal-${terminalCase.status}`,
        ),
      ).resolves.toMatchObject({ status: "pending" });
    }
  });

  it("transitions expired pending requests and records system history before replacement (SR-053, SR-056)", async () => {
    const prisma = getTestPrisma();
    const requesterUserId = REQUESTER_USER_IDS[0];

    if (requesterUserId === undefined) {
      throw new Error("Requester fixture is missing");
    }

    const now = new Date();
    const oldCreatedAt = new Date(now.getTime() - 15 * 24 * 60 * 60 * 1000);
    const oldRequest = await prisma.freeRequest.create({
      data: {
        listingId: EXPIRY_LISTING_ID,
        supplierUserId: SUPPLIER_USER_ID,
        requesterUserId,
        quantity: 1,
        note: null,
        listingTitleSnapshot: "Free request expiry",
        listingUnitSnapshot: "pcs",
        requesterNameSnapshot: "UMKM Requester 1",
        requesterTypeSnapshot: "umkm",
        requesterRegencyNameSnapshot: `Free Request Regency ${RUN_TAG}`,
        requesterDistrictNameSnapshot: `Free Request District ${RUN_TAG}`,
        requesterWhatsappSnapshot: "6281234567890",
        status: "pending",
        expiresAt: oldCreatedAt,
        createdAt: oldCreatedAt,
        updatedAt: oldCreatedAt,
      },
    });

    await prisma.freeRequestStatusHistory.create({
      data: {
        freeRequestId: oldRequest.id,
        actorType: "requester",
        actorUserId: requesterUserId,
        fromStatus: null,
        toStatus: "pending",
        createdAt: oldCreatedAt,
      },
    });

    const secondRequesterUserId = REQUESTER_USER_IDS[1];
    if (secondRequesterUserId === undefined) {
      throw new Error("Second requester fixture is missing");
    }
    const secondOldRequest = await prisma.freeRequest.create({
      data: {
        listingId: EXPIRY_LISTING_ID,
        supplierUserId: SUPPLIER_USER_ID,
        requesterUserId: secondRequesterUserId,
        quantity: 1,
        note: null,
        listingTitleSnapshot: "Free request expiry",
        listingUnitSnapshot: "pcs",
        requesterNameSnapshot: "UMKM Requester 2",
        requesterTypeSnapshot: "umkm",
        requesterRegencyNameSnapshot: `Free Request Regency ${RUN_TAG}`,
        requesterDistrictNameSnapshot: `Free Request District ${RUN_TAG}`,
        requesterWhatsappSnapshot: "6281234567891",
        status: "pending",
        expiresAt: oldCreatedAt,
        createdAt: oldCreatedAt,
        updatedAt: oldCreatedAt,
      },
    });
    await prisma.freeRequestStatusHistory.create({
      data: {
        freeRequestId: secondOldRequest.id,
        actorType: "requester",
        actorUserId: secondRequesterUserId,
        fromStatus: null,
        toStatus: "pending",
        createdAt: oldCreatedAt,
      },
    });

    const replacement = await freeRequestService.createFreeRequest(
      { userId: requesterUserId, role: "peminta" },
      { listingId: EXPIRY_LISTING_ID, quantity: 1 },
      "fr-expiry-replacement",
    );

    expect(replacement.status).toBe("pending");

    const [expired, expiryHistory, listing, replacementRow, initialHistory] =
      await Promise.all([
        prisma.freeRequest.findUniqueOrThrow({
          where: { id: oldRequest.id },
        }),
        prisma.freeRequestStatusHistory.findFirst({
          where: {
            freeRequestId: oldRequest.id,
            toStatus: "expired",
          },
        }),
        prisma.listing.findUniqueOrThrow({
          where: { id: EXPIRY_LISTING_ID },
        }),
        prisma.freeRequest.findUniqueOrThrow({
          where: { id: replacement.id },
        }),
        prisma.freeRequestStatusHistory.findFirst({
          where: {
            freeRequestId: replacement.id,
            toStatus: "pending",
          },
        }),
      ]);

    expect(expired.status).toBe("expired");
    expect(expired.decidedAt).not.toBeNull();
    expect(expiryHistory).toMatchObject({
      actorType: "system",
      actorUserId: null,
      fromStatus: "pending",
      toStatus: "expired",
      systemReason: "request_expired",
    });
    const expiryNotifications = await prisma.notification.findMany({
      where: {
        recipientUserId: requesterUserId,
        entityType: "free_request",
        entityId: oldRequest.id,
      },
    });
    expect(expiryNotifications).toHaveLength(1);
    expect(expiryNotifications[0]).toMatchObject({
      category: "free_request_expired",
      dedupKey: `free_request:${oldRequest.id}:expired`,
      aggregatedCount: 1,
    });
    expect(expiryNotifications[0]?.body).not.toContain("6281234567890");
    const secondExpiryNotifications = await prisma.notification.findMany({
      where: {
        recipientUserId: secondRequesterUserId,
        entityType: "free_request",
        entityId: secondOldRequest.id,
      },
    });
    expect(secondExpiryNotifications).toHaveLength(1);
    expect(secondExpiryNotifications[0]).toMatchObject({
      category: "free_request_expired",
      dedupKey: `free_request:${secondOldRequest.id}:expired`,
    });
    await expect(
      freeRequestService.createFreeRequest(
        { userId: requesterUserId, role: "peminta" },
        { listingId: EXPIRY_LISTING_ID, quantity: 1 },
        "fr-expiry-reprocessing",
      ),
    ).rejects.toMatchObject({ code: "QUOTA_EXCEEDED" });

    const [firstExpiryNotificationCount, secondExpiryNotificationCount] =
      await Promise.all([
        prisma.notification.count({
          where: {
            recipientUserId: requesterUserId,
            entityType: "free_request",
            entityId: oldRequest.id,
            category: "free_request_expired",
          },
        }),
        prisma.notification.count({
          where: {
            recipientUserId: secondRequesterUserId,
            entityType: "free_request",
            entityId: secondOldRequest.id,
            category: "free_request_expired",
          },
        }),
      ]);
    expect(firstExpiryNotificationCount).toBe(1);
    expect(secondExpiryNotificationCount).toBe(1);
    expect(listing.stockQuantity).toBe(3);
    expect(replacementRow).toMatchObject({
      listingTitleSnapshot: "Free request expiry",
      listingUnitSnapshot: "pcs",
      requesterNameSnapshot: "UMKM Requester 1",
      requesterTypeSnapshot: "umkm",
      requesterRegencyNameSnapshot: `Free Request Regency ${RUN_TAG}`,
      requesterDistrictNameSnapshot: `Free Request District ${RUN_TAG}`,
      requesterWhatsappSnapshot: "6281234567890",
      supplierUserId: SUPPLIER_USER_ID,
      status: "pending",
    });
    expect(initialHistory).toMatchObject({
      actorType: "requester",
      actorUserId: requesterUserId,
      fromStatus: null,
      toStatus: "pending",
    });
  });

  it("applies the cancellation cooldown only to the same requester/listing pair", async () => {
    const prisma = getTestPrisma();
    const requesterUserId = REQUESTER_USER_IDS[1];

    if (requesterUserId === undefined) {
      throw new Error("Requester fixture is missing");
    }

    const cancelledAt = new Date(Date.now() - 9 * 60 * 1000);
    const cancelled = await prisma.freeRequest.create({
      data: {
        listingId: COOLDOWN_LISTING_ID,
        supplierUserId: SUPPLIER_USER_ID,
        requesterUserId,
        quantity: 1,
        note: null,
        listingTitleSnapshot: "Free request cooldown",
        listingUnitSnapshot: "pcs",
        requesterNameSnapshot: "UMKM Requester 2",
        requesterTypeSnapshot: "umkm",
        requesterRegencyNameSnapshot: `Free Request Regency ${RUN_TAG}`,
        requesterDistrictNameSnapshot: `Free Request District ${RUN_TAG}`,
        requesterWhatsappSnapshot: "6281234567890",
        status: "cancelled",
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        cancelledAt,
      },
    });

    await expect(
      freeRequestService.createFreeRequest(
        { userId: requesterUserId, role: "peminta" },
        { listingId: COOLDOWN_LISTING_ID, quantity: 1 },
        "fr-cooldown-blocked",
      ),
    ).rejects.toMatchObject({
      code: "COOLDOWN_ACTIVE",
      retryAfterSeconds: expect.any(Number),
    });

    const cancelledAfter = await prisma.freeRequest.findUniqueOrThrow({
      where: { id: cancelled.id },
    });

    expect(cancelledAfter.status).toBe("cancelled");

    await expect(
      freeRequestService.createFreeRequest(
        { userId: requesterUserId, role: "peminta" },
        { listingId: PAIR_LISTING_ID, quantity: 1 },
        "fr-cooldown-different-listing",
      ),
    ).resolves.toMatchObject({ status: "pending" });
  });

  it("creates, aggregates, and respects read state for incoming supplier notifications (US501, US504)", async () => {
    const prisma = getTestPrisma();
    const requesterOne = REQUESTER_USER_IDS[7];
    const requesterTwo = REQUESTER_USER_IDS[8];
    const requesterThree = REQUESTER_USER_IDS[9];

    if (
      requesterOne === undefined ||
      requesterTwo === undefined ||
      requesterThree === undefined
    ) {
      throw new Error("Requester fixtures are missing");
    }

    await freeRequestService.createFreeRequest(
      { userId: requesterOne, role: "peminta" },
      { listingId: NOTIFICATION_LISTING_ID, quantity: 1 },
      "fr-notif-1",
    );

    const firstNotifications = await prisma.notification.findMany({
      where: {
        recipientUserId: SUPPLIER_USER_ID,
        entityId: NOTIFICATION_LISTING_ID,
      },
      orderBy: { createdAt: "asc" },
    });

    expect(firstNotifications).toHaveLength(1);
    const firstNotification = firstNotifications[0];

    expect(firstNotification).toMatchObject({
      recipientUserId: SUPPLIER_USER_ID,
      category: "free_request_incoming",
      entityType: "listing",
      entityId: NOTIFICATION_LISTING_ID,
      aggregatedCount: 1,
      isRead: false,
    });
    expect(firstNotification?.body).not.toContain("6281234567890");
    expect(firstNotification?.body).not.toContain("UMKM Requester");

    await new Promise((resolve) => setTimeout(resolve, 20));

    await freeRequestService.createFreeRequest(
      { userId: requesterTwo, role: "peminta" },
      { listingId: NOTIFICATION_LISTING_ID, quantity: 1 },
      "fr-notif-2",
    );

    const aggregatedNotifications = await prisma.notification.findMany({
      where: {
        recipientUserId: SUPPLIER_USER_ID,
        entityId: NOTIFICATION_LISTING_ID,
      },
    });

    expect(aggregatedNotifications).toHaveLength(1);
    expect(aggregatedNotifications[0]?.aggregatedCount).toBe(2);
    expect(
      aggregatedNotifications[0]?.updatedAt.getTime(),
    ).toBeGreaterThanOrEqual(firstNotification?.updatedAt.getTime() ?? 0);

    await prisma.notification.update({
      where: { id: aggregatedNotifications[0]?.id },
      data: { isRead: true, readAt: new Date() },
    });

    await freeRequestService.createFreeRequest(
      { userId: requesterThree, role: "peminta" },
      { listingId: NOTIFICATION_LISTING_ID, quantity: 1 },
      "fr-notif-3",
    );

    const afterReadNotifications = await prisma.notification.findMany({
      where: {
        recipientUserId: SUPPLIER_USER_ID,
        entityId: NOTIFICATION_LISTING_ID,
      },
      orderBy: { createdAt: "asc" },
    });

    expect(afterReadNotifications).toHaveLength(2);
    expect(afterReadNotifications[0]?.isRead).toBe(true);
    expect(afterReadNotifications[0]?.aggregatedCount).toBe(2);
    expect(afterReadNotifications[1]?.isRead).toBe(false);
    expect(afterReadNotifications[1]?.aggregatedCount).toBe(1);

    await expect(
      freeRequestService.createFreeRequest(
        { userId: requesterThree, role: "peminta" },
        { listingId: NOTIFICATION_LISTING_ID, quantity: 1 },
        "fr-notif-4-failed-duplicate",
      ),
    ).rejects.toMatchObject({ code: "QUOTA_EXCEEDED", httpStatus: 422 });

    const afterFailureNotifications = await prisma.notification.findMany({
      where: {
        recipientUserId: SUPPLIER_USER_ID,
        entityId: NOTIFICATION_LISTING_ID,
      },
      orderBy: { createdAt: "asc" },
    });

    expect(afterFailureNotifications).toHaveLength(2);
    expect(afterFailureNotifications[1]?.aggregatedCount).toBe(1);
  });

  it("aggregates concurrent incoming requests into one unread notification row", async () => {
    const prisma = getTestPrisma();
    const requesterOne = REQUESTER_USER_IDS[10];
    const requesterTwo = REQUESTER_USER_IDS[11];

    if (requesterOne === undefined || requesterTwo === undefined) {
      throw new Error("Requester fixtures are missing");
    }

    const results = await Promise.all([
      freeRequestService.createFreeRequest(
        { userId: requesterOne, role: "peminta" },
        { listingId: NOTIFICATION_CONCURRENT_LISTING_ID, quantity: 1 },
        "fr-notif-conc-1",
      ),
      freeRequestService.createFreeRequest(
        { userId: requesterTwo, role: "peminta" },
        { listingId: NOTIFICATION_CONCURRENT_LISTING_ID, quantity: 1 },
        "fr-notif-conc-2",
      ),
    ]);

    expect(results).toHaveLength(2);

    const notifications = await prisma.notification.findMany({
      where: {
        recipientUserId: SUPPLIER_USER_ID,
        entityId: NOTIFICATION_CONCURRENT_LISTING_ID,
        isRead: false,
      },
    });

    expect(notifications).toHaveLength(1);
    expect(notifications[0]?.aggregatedCount).toBe(2);
  });

  it("rolls back the entire free-request transaction if writing the notification fails", async () => {
    const prisma = getTestPrisma();
    const requesterUserId = REQUESTER_USER_IDS[12];

    if (requesterUserId === undefined) {
      throw new Error("Requester fixture is missing");
    }

    const fnName = `fail_notif_${RUN_TAG.replace(/-/gu, "_")}`;
    const triggerName = `trg_${fnName}`;

    await prisma.$executeRawUnsafe(`
      CREATE OR REPLACE FUNCTION "${fnName}"()
      RETURNS trigger AS $$
      BEGIN
        IF NEW.entity_id = '${NOTIFICATION_ROLLBACK_LISTING_ID}'::uuid THEN
          RAISE EXCEPTION 'Simulated notification write failure';
        END IF;
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql;
    `);
    await prisma.$executeRawUnsafe(`
      CREATE TRIGGER "${triggerName}"
      BEFORE INSERT ON "notifications"
      FOR EACH ROW
      EXECUTE FUNCTION "${fnName}"();
    `);

    try {
      await expect(
        freeRequestService.createFreeRequest(
          { userId: requesterUserId, role: "peminta" },
          { listingId: NOTIFICATION_ROLLBACK_LISTING_ID, quantity: 1 },
          "fr-notif-rollback",
        ),
      ).rejects.toMatchObject({ code: "INTERNAL_ERROR", httpStatus: 500 });

      const [requestsCount, historiesCount, notificationsCount] =
        await Promise.all([
          prisma.freeRequest.count({
            where: { listingId: NOTIFICATION_ROLLBACK_LISTING_ID },
          }),
          prisma.freeRequestStatusHistory.count({
            where: {
              freeRequest: { listingId: NOTIFICATION_ROLLBACK_LISTING_ID },
            },
          }),
          prisma.notification.count({
            where: { entityId: NOTIFICATION_ROLLBACK_LISTING_ID },
          }),
        ]);

      expect(requestsCount).toBe(0);
      expect(historiesCount).toBe(0);
      expect(notificationsCount).toBe(0);
    } finally {
      await prisma.$executeRawUnsafe(
        `DROP TRIGGER IF EXISTS "${triggerName}" ON "notifications"`,
      );
      await prisma.$executeRawUnsafe(`DROP FUNCTION IF EXISTS "${fnName}"()`);
    }
  });
});
