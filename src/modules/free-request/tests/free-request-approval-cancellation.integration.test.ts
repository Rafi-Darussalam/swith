import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { DomainError } from "@/lib/errors";
import { listingService } from "@/modules/listing/listing-service";

import {
  disconnectTestPrisma,
  getTestPrisma,
} from "../../../../test/helpers/db";
import { freeRequestService } from "..";

const RUN_TAG = randomUUID().slice(0, 8);
const SUPPLIER_USER_ID = "cancel-sup-" + RUN_TAG;
const REQUESTER_USER_IDS = [
  "cancel-req-" + RUN_TAG + "-0",
  "cancel-req-" + RUN_TAG + "-1",
  "cancel-req-" + RUN_TAG + "-2",
  "cancel-req-" + RUN_TAG + "-3",
];
const REGENCY_ID = "cr-" + RUN_TAG;
const DISTRICT_ID = "cd-" + RUN_TAG;
const LISTING_IDS: string[] = [];

const createFreeListing = async (
  stockQuantity: number,
  status: "active" | "out_of_stock" | "closed" = "active",
) => {
  const prisma = getTestPrisma();
  const listing = await prisma.listing.create({
    data: {
      supplierUserId: SUPPLIER_USER_ID,
      category: "barang_berlebih",
      listingType: "free",
      title: "Supplier approval cancellation fixture",
      description: "Fixture untuk pengujian pembatalan persetujuan.",
      stockQuantity,
      unit: "pcs",
      pricePerUnit: null,
      regencyId: REGENCY_ID,
      districtId: DISTRICT_ID,
      status,
      closedAt: status === "closed" ? new Date() : null,
    },
  });
  LISTING_IDS.push(listing.id);
  return listing;
};

const createRequest = async (
  listingId: string,
  requesterUserId: string,
  quantity: number,
  status: "pending" | "approved",
) => {
  const prisma = getTestPrisma();
  const createdAt = new Date(Date.now() - 60 * 1000);
  const decidedAt = status === "approved" ? new Date() : null;
  const request = await prisma.freeRequest.create({
    data: {
      listingId,
      supplierUserId: SUPPLIER_USER_ID,
      requesterUserId,
      quantity,
      note: null,
      listingTitleSnapshot: "Supplier approval cancellation fixture",
      listingUnitSnapshot: "pcs",
      requesterNameSnapshot: "Cancellation Requester",
      requesterTypeSnapshot: "umkm",
      requesterRegencyNameSnapshot: "Cancellation Regency " + RUN_TAG,
      requesterDistrictNameSnapshot: "Cancellation District " + RUN_TAG,
      requesterWhatsappSnapshot: "6281234567890",
      status,
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      decidedAt,
      createdAt,
      updatedAt: decidedAt ?? createdAt,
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

  if (status === "approved") {
    await prisma.freeRequestStatusHistory.create({
      data: {
        freeRequestId: request.id,
        actorType: "supplier",
        actorUserId: SUPPLIER_USER_ID,
        fromStatus: "pending",
        toStatus: "approved",
        createdAt: decidedAt!,
      },
    });
  }

  return request;
};

describe("Free Request supplier approval cancellation (integration, US502 Stage 4)", () => {
  beforeAll(async () => {
    const prisma = getTestPrisma();

    await prisma.regency.create({
      data: {
        id: REGENCY_ID,
        name: "Cancellation Regency " + RUN_TAG,
        isActive: true,
        districts: {
          create: {
            id: DISTRICT_ID,
            name: "Cancellation District " + RUN_TAG,
            isActive: true,
          },
        },
      },
    });

    await prisma.user.createMany({
      data: [
        {
          id: SUPPLIER_USER_ID,
          name: "Cancellation Supplier",
          email: "cancel-supplier-" + RUN_TAG + "@example.test",
          role: "pemasok",
        },
        ...REQUESTER_USER_IDS.map((id, index) => ({
          id,
          name: "Cancellation Requester " + (index + 1),
          email: "cancel-requester-" + RUN_TAG + "-" + index + "@example.test",
          role: "peminta" as const,
        })),
      ],
    });

    const profile = await prisma.supplierProfile.create({
      data: {
        userId: SUPPLIER_USER_ID,
        verificationStatus: "verified",
      },
    });

    const submission = await prisma.supplierProfileSubmission.create({
      data: {
        supplierProfileId: profile.id,
        submissionType: "initial",
        businessName: "CV Cancellation Supplier",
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
      where: { id: profile.id },
      data: { activeSubmissionId: submission.id },
    });
  });

  afterAll(async () => {
    const prisma = getTestPrisma();

    await prisma.notification.deleteMany({
      where: { recipientUserId: { in: REQUESTER_USER_IDS } },
    });
    await prisma.freeRequestStatusHistory.deleteMany({
      where: { freeRequest: { supplierUserId: SUPPLIER_USER_ID } },
    });
    await prisma.freeRequest.deleteMany({
      where: { supplierUserId: SUPPLIER_USER_ID },
    });
    await prisma.listing.deleteMany({
      where: { id: { in: LISTING_IDS } },
    });

    const profiles = await prisma.supplierProfile.findMany({
      where: { userId: SUPPLIER_USER_ID },
      select: { id: true },
    });
    const profileIds = profiles.map((profile) => profile.id);

    await prisma.supplierProfile.updateMany({
      where: { id: { in: profileIds } },
      data: { activeSubmissionId: null },
    });
    await prisma.supplierProfileSubmission.deleteMany({
      where: { supplierProfileId: { in: profileIds } },
    });
    await prisma.supplierProfile.deleteMany({
      where: { id: { in: profileIds } },
    });
    await prisma.user.deleteMany({
      where: { id: { in: [SUPPLIER_USER_ID, ...REQUESTER_USER_IDS] } },
    });
    await prisma.district.deleteMany({ where: { id: DISTRICT_ID } });
    await prisma.regency.deleteMany({ where: { id: REGENCY_ID } });
    await disconnectTestPrisma();
  });

  it("restores exactly the request quantity, increments version, and records the transition", async () => {
    const prisma = getTestPrisma();
    const listing = await createFreeListing(4);
    const request = await createRequest(
      listing.id,
      REQUESTER_USER_IDS[0]!,
      3,
      "approved",
    );

    const result = await freeRequestService.cancelFreeRequestApproval(
      { userId: SUPPLIER_USER_ID, role: "pemasok" },
      request.id,
      "integration-cancel-active",
    );

    const [updatedListing, updatedRequest, histories] = await Promise.all([
      prisma.listing.findUniqueOrThrow({ where: { id: listing.id } }),
      prisma.freeRequest.findUniqueOrThrow({ where: { id: request.id } }),
      prisma.freeRequestStatusHistory.findMany({
        where: {
          freeRequestId: request.id,
          fromStatus: "approved",
          toStatus: "cancelled_by_supplier",
        },
      }),
    ]);

    expect(result).toMatchObject({
      id: request.id,
      status: "cancelled_by_supplier",
    });
    expect(updatedRequest).toMatchObject({
      status: "cancelled_by_supplier",
      cancelledAt: expect.any(Date),
    });
    expect(updatedListing).toMatchObject({
      stockQuantity: 7,
      status: "active",
      version: listing.version + 1,
    });
    expect(histories).toHaveLength(1);
    expect(histories[0]).toMatchObject({
      actorType: "supplier",
      actorUserId: SUPPLIER_USER_ID,
      fromStatus: "approved",
      toStatus: "cancelled_by_supplier",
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
      category: "free_request_cancelled_by_supplier",
      dedupKey: `free_request:${request.id}:cancelled_by_supplier`,
      aggregatedCount: 1,
    });
    expect(notifications[0]?.body).not.toContain("6281234567890");
  });

  it("reactivates an out-of-stock listing after restoring stock", async () => {
    const prisma = getTestPrisma();
    const listing = await createFreeListing(0, "out_of_stock");
    const request = await createRequest(
      listing.id,
      REQUESTER_USER_IDS[1]!,
      2,
      "approved",
    );

    await freeRequestService.cancelFreeRequestApproval(
      { userId: SUPPLIER_USER_ID, role: "pemasok" },
      request.id,
      "integration-cancel-out-of-stock",
    );

    const updatedListing = await prisma.listing.findUniqueOrThrow({
      where: { id: listing.id },
    });

    expect(updatedListing).toMatchObject({
      stockQuantity: 2,
      status: "active",
      version: listing.version + 1,
    });
  });

  it("restores stock without reopening a closed listing", async () => {
    const prisma = getTestPrisma();
    const listing = await createFreeListing(0, "closed");
    const request = await createRequest(
      listing.id,
      REQUESTER_USER_IDS[2]!,
      4,
      "approved",
    );

    await freeRequestService.cancelFreeRequestApproval(
      { userId: SUPPLIER_USER_ID, role: "pemasok" },
      request.id,
      "integration-cancel-closed",
    );

    const updatedListing = await prisma.listing.findUniqueOrThrow({
      where: { id: listing.id },
    });

    expect(updatedListing).toMatchObject({
      stockQuantity: 4,
      status: "closed",
      version: listing.version + 1,
    });
  });

  it("serializes two cancellations and restores stock only once", async () => {
    const prisma = getTestPrisma();
    const listing = await createFreeListing(5);
    const request = await createRequest(
      listing.id,
      REQUESTER_USER_IDS[0]!,
      2,
      "approved",
    );

    const results = await Promise.allSettled([
      freeRequestService.cancelFreeRequestApproval(
        { userId: SUPPLIER_USER_ID, role: "pemasok" },
        request.id,
        "integration-cancel-double-a",
      ),
      freeRequestService.cancelFreeRequestApproval(
        { userId: SUPPLIER_USER_ID, role: "pemasok" },
        request.id,
        "integration-cancel-double-b",
      ),
    ]);

    expect(results.filter((item) => item.status === "fulfilled")).toHaveLength(
      1,
    );
    const failed = results.find((item) => item.status === "rejected");
    expect(failed?.status).toBe("rejected");
    if (failed?.status === "rejected") {
      expect(failed.reason).toBeInstanceOf(DomainError);
      expect(failed.reason.code).toBe("ALREADY_DECIDED");
    }

    const [updatedListing, updatedRequest, historyCount] = await Promise.all([
      prisma.listing.findUniqueOrThrow({ where: { id: listing.id } }),
      prisma.freeRequest.findUniqueOrThrow({ where: { id: request.id } }),
      prisma.freeRequestStatusHistory.count({
        where: {
          freeRequestId: request.id,
          fromStatus: "approved",
          toStatus: "cancelled_by_supplier",
        },
      }),
    ]);

    expect(updatedListing.stockQuantity).toBe(7);
    expect(updatedListing.version).toBe(listing.version + 1);
    expect(updatedRequest.status).toBe("cancelled_by_supplier");
    expect(historyCount).toBe(1);
    const notificationCount = await prisma.notification.count({
      where: {
        recipientUserId: REQUESTER_USER_IDS[0]!,
        entityType: "free_request",
        entityId: request.id,
        category: "free_request_cancelled_by_supplier",
      },
    });
    expect(notificationCount).toBe(1);
  });

  it("serializes cancellation with listing closure and preserves closed status", async () => {
    const prisma = getTestPrisma();
    const listing = await createFreeListing(0, "out_of_stock");
    const request = await createRequest(
      listing.id,
      REQUESTER_USER_IDS[1]!,
      2,
      "approved",
    );

    const [cancelResult, closeResult] = await Promise.all([
      freeRequestService.cancelFreeRequestApproval(
        { userId: SUPPLIER_USER_ID, role: "pemasok" },
        request.id,
        "integration-cancel-close-race",
      ),
      listingService.closeListing(
        { userId: SUPPLIER_USER_ID, role: "pemasok" },
        listing.id,
        "integration-close-cancel-race",
      ),
    ]);

    expect(cancelResult.status).toBe("cancelled_by_supplier");
    expect(closeResult.status).toBe("closed");

    const [updatedListing, updatedRequest, cancellationHistoryCount] =
      await Promise.all([
        prisma.listing.findUniqueOrThrow({ where: { id: listing.id } }),
        prisma.freeRequest.findUniqueOrThrow({ where: { id: request.id } }),
        prisma.freeRequestStatusHistory.count({
          where: {
            freeRequestId: request.id,
            fromStatus: "approved",
            toStatus: "cancelled_by_supplier",
          },
        }),
      ]);

    expect(updatedListing).toMatchObject({
      stockQuantity: 2,
      status: "closed",
      version: listing.version + 2,
    });
    expect(updatedRequest.status).toBe("cancelled_by_supplier");
    expect(cancellationHistoryCount).toBe(1);
  });

  it("serializes cancellation against another stock approval on the same listing", async () => {
    const prisma = getTestPrisma();
    const listing = await createFreeListing(4);
    const approvedRequest = await createRequest(
      listing.id,
      REQUESTER_USER_IDS[0]!,
      2,
      "approved",
    );
    const pendingRequest = await createRequest(
      listing.id,
      REQUESTER_USER_IDS[1]!,
      3,
      "pending",
    );

    const [cancelResult, approvalResult] = await Promise.all([
      freeRequestService.cancelFreeRequestApproval(
        { userId: SUPPLIER_USER_ID, role: "pemasok" },
        approvedRequest.id,
        "integration-cancel-stock-race",
      ),
      freeRequestService.approveFreeRequest(
        { userId: SUPPLIER_USER_ID, role: "pemasok" },
        pendingRequest.id,
        "integration-approve-stock-race",
      ),
    ]);

    expect(cancelResult.status).toBe("cancelled_by_supplier");
    expect(approvalResult.status).toBe("approved");

    const [updatedListing, updatedApproved, updatedPending] = await Promise.all(
      [
        prisma.listing.findUniqueOrThrow({ where: { id: listing.id } }),
        prisma.freeRequest.findUniqueOrThrow({
          where: { id: approvedRequest.id },
        }),
        prisma.freeRequest.findUniqueOrThrow({
          where: { id: pendingRequest.id },
        }),
      ],
    );

    expect(updatedListing).toMatchObject({
      stockQuantity: 3,
      status: "active",
      version: listing.version + 2,
    });
    expect(updatedApproved.status).toBe("cancelled_by_supplier");
    expect(updatedPending.status).toBe("approved");
  });

  it("serializes cancellation against an approval still in progress", async () => {
    const prisma = getTestPrisma();
    const listing = await createFreeListing(5);
    const pendingRequest = await createRequest(
      listing.id,
      REQUESTER_USER_IDS[2]!,
      2,
      "pending",
    );

    const [cancelResults, approvalResults] = await Promise.all([
      Promise.allSettled([
        freeRequestService.cancelFreeRequestApproval(
          { userId: SUPPLIER_USER_ID, role: "pemasok" },
          pendingRequest.id,
          "integration-cancel-approval-race",
        ),
      ]),
      Promise.allSettled([
        freeRequestService.approveFreeRequest(
          { userId: SUPPLIER_USER_ID, role: "pemasok" },
          pendingRequest.id,
          "integration-approve-cancel-race",
        ),
      ]),
    ]);

    const cancellation = cancelResults[0]!;
    const approval = approvalResults[0]!;
    expect(approval.status).toBe("fulfilled");
    if (approval.status === "fulfilled") {
      expect(approval.value.status).toBe("approved");
    }

    const cancellationSucceeded = cancellation.status === "fulfilled";
    if (!cancellationSucceeded) {
      expect(cancellation.status).toBe("rejected");
      if (cancellation.status === "rejected") {
        expect(cancellation.reason).toBeInstanceOf(DomainError);
        expect(cancellation.reason.code).toBe("ALREADY_DECIDED");
      }
    }

    const [updatedListing, updatedRequest, decisionHistories] =
      await Promise.all([
        prisma.listing.findUniqueOrThrow({ where: { id: listing.id } }),
        prisma.freeRequest.findUniqueOrThrow({
          where: { id: pendingRequest.id },
        }),
        prisma.freeRequestStatusHistory.findMany({
          where: {
            freeRequestId: pendingRequest.id,
            toStatus: {
              in: ["approved", "cancelled_by_supplier"],
            },
          },
        }),
      ]);

    expect(updatedRequest.status).toBe(
      cancellationSucceeded ? "cancelled_by_supplier" : "approved",
    );
    expect(updatedListing.stockQuantity).toBe(cancellationSucceeded ? 5 : 3);
    expect(updatedListing.version).toBe(
      listing.version + (cancellationSucceeded ? 2 : 1),
    );
    expect(decisionHistories).toHaveLength(cancellationSucceeded ? 2 : 1);
  });

  it("rolls back status cancellation when stock restoration fails", async () => {
    const prisma = getTestPrisma();
    const listing = await createFreeListing(5);
    const request = await createRequest(
      listing.id,
      REQUESTER_USER_IDS[3]!,
      1,
      "approved",
    );

    // Integer overflow makes the listing update fail after the request status
    // update has run inside the same transaction.
    await prisma.listing.update({
      where: { id: listing.id },
      data: { version: 2_147_483_647 },
    });

    await expect(
      freeRequestService.cancelFreeRequestApproval(
        { userId: SUPPLIER_USER_ID, role: "pemasok" },
        request.id,
        "integration-cancel-rollback",
      ),
    ).rejects.toMatchObject({
      code: "INTERNAL_ERROR",
      httpStatus: 500,
    });

    const [updatedListing, updatedRequest, historyCount] = await Promise.all([
      prisma.listing.findUniqueOrThrow({ where: { id: listing.id } }),
      prisma.freeRequest.findUniqueOrThrow({ where: { id: request.id } }),
      prisma.freeRequestStatusHistory.count({
        where: {
          freeRequestId: request.id,
          fromStatus: "approved",
          toStatus: "cancelled_by_supplier",
        },
      }),
    ]);

    expect(updatedListing.stockQuantity).toBe(5);
    expect(updatedListing.version).toBe(2_147_483_647);
    expect(updatedRequest.status).toBe("approved");
    expect(updatedRequest.cancelledAt).toBeNull();
    expect(historyCount).toBe(0);
    const notificationCount = await prisma.notification.count({
      where: {
        recipientUserId: REQUESTER_USER_IDS[3]!,
        entityType: "free_request",
        entityId: request.id,
        category: "free_request_cancelled_by_supplier",
      },
    });
    expect(notificationCount).toBe(0);
  });
});
