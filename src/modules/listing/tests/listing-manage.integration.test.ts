import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  disconnectTestPrisma,
  getTestPrisma,
} from "../../../../test/helpers/db";
import {
  assertListingAcceptsTransactions,
  listingService,
} from "../listing-service";

const RUN_TAG = randomUUID().slice(0, 8);
const REGENCY_ID = `lmr-${RUN_TAG}`;
const DISTRICT_ID = `lmd-${RUN_TAG}`;
const OWNER_ID = `int-mown-${RUN_TAG}`;
const OTHER_SUPPLIER_ID = `int-moth-${RUN_TAG}`;
const REQUESTER_ID = `int-mreq-${RUN_TAG}`;

const setupVerifiedSupplier = async (userId: string, businessName: string) => {
  const prisma = getTestPrisma();

  const profile = await prisma.supplierProfile.create({
    data: {
      userId,
      verificationStatus: "verified",
    },
  });

  const submission = await prisma.supplierProfileSubmission.create({
    data: {
      supplierProfileId: profile.id,
      submissionType: "initial",
      businessName,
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
};

describe("Edit & Close Listing (integration)", () => {
  beforeAll(async () => {
    const prisma = getTestPrisma();

    await prisma.regency.create({
      data: {
        id: REGENCY_ID,
        name: `Manage Regency ${RUN_TAG}`,
        isActive: true,
        districts: {
          create: {
            id: DISTRICT_ID,
            name: `Manage District ${RUN_TAG}`,
            isActive: true,
          },
        },
      },
    });

    await prisma.user.createMany({
      data: [
        {
          id: OWNER_ID,
          name: "Owner Pemasok",
          email: `mown-${RUN_TAG}@example.test`,
          role: "pemasok",
        },
        {
          id: OTHER_SUPPLIER_ID,
          name: "Other Pemasok",
          email: `moth-${RUN_TAG}@example.test`,
          role: "pemasok",
        },
        {
          id: REQUESTER_ID,
          name: "Requester",
          email: `mreq-${RUN_TAG}@example.test`,
          role: "peminta",
        },
      ],
    });

    await setupVerifiedSupplier(OWNER_ID, "CV Owner");
    await setupVerifiedSupplier(OTHER_SUPPLIER_ID, "CV Other");
  });

  afterAll(async () => {
    const prisma = getTestPrisma();

    await prisma.notification.deleteMany({
      where: { recipientUserId: REQUESTER_ID },
    });

    await prisma.freeRequest.deleteMany({
      where: { supplierUserId: { in: [OWNER_ID, OTHER_SUPPLIER_ID] } },
    });

    await prisma.listing.deleteMany({
      where: { supplierUserId: { in: [OWNER_ID, OTHER_SUPPLIER_ID] } },
    });

    await prisma.supplierProfile.updateMany({
      where: { userId: { in: [OWNER_ID, OTHER_SUPPLIER_ID] } },
      data: { activeSubmissionId: null },
    });

    await prisma.user.deleteMany({
      where: { id: { in: [OWNER_ID, OTHER_SUPPLIER_ID, REQUESTER_ID] } },
    });

    await prisma.district.deleteMany({ where: { id: DISTRICT_ID } });
    await prisma.regency.deleteMany({ where: { id: REGENCY_ID } });

    await disconnectTestPrisma();
  });

  it("enforces optimistic locking and ownership when updating a listing (US-203, SR-047, SR-060)", async () => {
    const photoKey = `listings/${randomUUID()}.jpg`;

    const created = await listingService.createListing(
      { userId: OWNER_ID, role: "pemasok" },
      {
        category: "bahan_sisa_produksi",
        listingType: "paid",
        title: "Kain Awal",
        description: "Deskripsi awal kain sisa produksi.",
        stockQuantity: 10,
        unit: "kg",
        pricePerUnit: 15_000,
        regencyId: REGENCY_ID,
        districtId: DISTRICT_ID,
        photos: [
          {
            storageKey: photoKey,
            mimeType: "image/jpeg",
            sizeBytes: 120_000,
          },
        ],
      },
    );

    await expect(
      listingService.updateListing(
        { userId: OTHER_SUPPLIER_ID, role: "pemasok" },
        {
          listingId: created.id,
          expectedVersion: 1,
          category: "bahan_sisa_produksi",
          listingType: "paid",
          title: "Diubah Orang Lain",
          description: "Seharusnya ditolak oleh server.",
          stockQuantity: 10,
          unit: "kg",
          pricePerUnit: 15_000,
          regencyId: REGENCY_ID,
          districtId: DISTRICT_ID,
          photos: [
            {
              storageKey: photoKey,
              mimeType: "image/jpeg",
              sizeBytes: 120_000,
            },
          ],
        },
      ),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      httpStatus: 403,
    });

    const updated = await listingService.updateListing(
      { userId: OWNER_ID, role: "pemasok" },
      {
        listingId: created.id,
        expectedVersion: 1,
        category: "bahan_sisa_produksi",
        listingType: "paid",
        title: "Kain Diperbarui",
        description: "Deskripsi baru yang lebih lengkap.",
        stockQuantity: 0,
        unit: "kg",
        pricePerUnit: 18_000,
        regencyId: REGENCY_ID,
        districtId: DISTRICT_ID,
        photos: [
          {
            storageKey: photoKey,
            mimeType: "image/jpeg",
            sizeBytes: 120_000,
          },
        ],
      },
    );

    expect(updated.version).toBe(2);
    expect(updated.status).toBe("out_of_stock");

    await expect(
      listingService.updateListing(
        { userId: OWNER_ID, role: "pemasok" },
        {
          listingId: created.id,
          expectedVersion: 1,
          category: "bahan_sisa_produksi",
          listingType: "paid",
          title: "Stale Update",
          description: "Versi lama harus ditolak.",
          stockQuantity: 5,
          unit: "kg",
          pricePerUnit: 18_000,
          regencyId: REGENCY_ID,
          districtId: DISTRICT_ID,
          photos: [
            {
              storageKey: photoKey,
              mimeType: "image/jpeg",
              sizeBytes: 120_000,
            },
          ],
        },
      ),
    ).rejects.toMatchObject({
      code: "STALE_VERSION",
      httpStatus: 409,
      details: {
        currentStockQuantity: 0,
        currentVersion: 2,
      },
    });
  });

  it("closes a free listing atomically, auto-rejects pending requests, keeps approved requests, and blocks new transactions (US-204, SR-046, SR-061)", async () => {
    const prisma = getTestPrisma();
    const photoKey = `listings/${randomUUID()}.png`;

    const created = await listingService.createListing(
      { userId: OWNER_ID, role: "pemasok" },
      {
        category: "barang_berlebih",
        listingType: "free",
        title: "Kardus Gratis",
        description: "Kardus bekas bersih untuk pengemasan.",
        stockQuantity: 20,
        unit: "ikat",
        pricePerUnit: null,
        regencyId: REGENCY_ID,
        districtId: DISTRICT_ID,
        photos: [
          {
            storageKey: photoKey,
            mimeType: "image/png",
            sizeBytes: 80_000,
          },
        ],
      },
    );

    const expiresAt = new Date(Date.now() + 86_400_000);

    const pendingReq = await prisma.freeRequest.create({
      data: {
        listingId: created.id,
        supplierUserId: OWNER_ID,
        requesterUserId: REQUESTER_ID,
        quantity: 2,
        listingTitleSnapshot: created.title,
        listingUnitSnapshot: created.unit,
        requesterNameSnapshot: "Peminta Uji",
        requesterTypeSnapshot: "umkm",
        requesterRegencyNameSnapshot: "Kota Bandung",
        requesterDistrictNameSnapshot: "Cicendo",
        requesterWhatsappSnapshot: "6281234567891",
        status: "pending",
        expiresAt,
      },
    });

    const approvedReq = await prisma.freeRequest.create({
      data: {
        listingId: created.id,
        supplierUserId: OWNER_ID,
        requesterUserId: REQUESTER_ID,
        quantity: 3,
        listingTitleSnapshot: created.title,
        listingUnitSnapshot: created.unit,
        requesterNameSnapshot: "Peminta Uji",
        requesterTypeSnapshot: "umkm",
        requesterRegencyNameSnapshot: "Kota Bandung",
        requesterDistrictNameSnapshot: "Cicendo",
        requesterWhatsappSnapshot: "6281234567891",
        status: "approved",
        expiresAt,
      },
    });

    const closed = await listingService.closeListing(
      { userId: OWNER_ID, role: "pemasok" },
      created.id,
    );

    expect(closed.status).toBe("closed");
    expect(closed.rejectedFreeRequestCount).toBe(1);

    const [reloadedPending, reloadedApproved, historyCount] = await Promise.all(
      [
        prisma.freeRequest.findUniqueOrThrow({ where: { id: pendingReq.id } }),
        prisma.freeRequest.findUniqueOrThrow({ where: { id: approvedReq.id } }),
        prisma.freeRequestStatusHistory.count({
          where: {
            freeRequestId: pendingReq.id,
            actorType: "system",
            toStatus: "rejected",
            systemReason: "listing_closed",
          },
        }),
      ],
    );

    expect(reloadedPending.status).toBe("rejected");
    expect(reloadedApproved.status).toBe("approved");
    expect(historyCount).toBe(1);

    expect(() => {
      assertListingAcceptsTransactions({
        status: closed.status,
        stockQuantity: 20,
      });
    }).toThrow();
  });
});
