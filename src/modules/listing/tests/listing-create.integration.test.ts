import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { DomainError } from "@/lib/errors";

import {
  disconnectTestPrisma,
  getTestPrisma,
} from "../../../../test/helpers/db";
import { listingService } from "../listing-service";

const RUN_TAG = randomUUID().slice(0, 8);
const REGENCY_ID = `lr-${RUN_TAG}`;
const DISTRICT_ID = `ld-${RUN_TAG}`;
const VERIFIED_SUPPLIER_ID = `int-vsup-${RUN_TAG}`;
const PENDING_SUPPLIER_ID = `int-psup-${RUN_TAG}`;
const REQUESTER_ID = `int-lreq-${RUN_TAG}`;

describe("Create Listing (integration)", () => {
  beforeAll(async () => {
    const prisma = getTestPrisma();

    await prisma.regency.create({
      data: {
        id: REGENCY_ID,
        name: `Listing Regency ${RUN_TAG}`,
        isActive: true,
        districts: {
          create: {
            id: DISTRICT_ID,
            name: `Listing District ${RUN_TAG}`,
            isActive: true,
          },
        },
      },
    });

    await prisma.user.createMany({
      data: [
        {
          id: VERIFIED_SUPPLIER_ID,
          name: "Verified Pemasok",
          email: `vsup-${RUN_TAG}@example.test`,
          role: "pemasok",
        },
        {
          id: PENDING_SUPPLIER_ID,
          name: "Pending Pemasok",
          email: `psup-${RUN_TAG}@example.test`,
          role: "pemasok",
        },
        {
          id: REQUESTER_ID,
          name: "Listing Peminta",
          email: `lreq-${RUN_TAG}@example.test`,
          role: "peminta",
        },
      ],
    });

    const verifiedProfile = await prisma.supplierProfile.create({
      data: {
        userId: VERIFIED_SUPPLIER_ID,
        verificationStatus: "verified",
      },
    });

    const submission = await prisma.supplierProfileSubmission.create({
      data: {
        supplierProfileId: verifiedProfile.id,
        submissionType: "initial",
        businessName: "CV Sinar Tekstil",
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
      where: { id: verifiedProfile.id },
      data: { activeSubmissionId: submission.id },
    });

    await prisma.supplierProfile.create({
      data: {
        userId: PENDING_SUPPLIER_ID,
        verificationStatus: "pending",
      },
    });
  });

  afterAll(async () => {
    const prisma = getTestPrisma();

    await prisma.listing.deleteMany({
      where: {
        supplierUserId: { in: [VERIFIED_SUPPLIER_ID, PENDING_SUPPLIER_ID] },
      },
    });

    await prisma.supplierProfile.updateMany({
      where: { userId: VERIFIED_SUPPLIER_ID },
      data: { activeSubmissionId: null },
    });

    await prisma.user.deleteMany({
      where: {
        id: { in: [VERIFIED_SUPPLIER_ID, PENDING_SUPPLIER_ID, REQUESTER_ID] },
      },
    });

    await prisma.district.deleteMany({ where: { id: DISTRICT_ID } });
    await prisma.regency.deleteMany({ where: { id: REGENCY_ID } });

    await disconnectTestPrisma();
  });

  it("persists a paid listing with photos for a verified supplier", async () => {
    const photoKey = `listings/${randomUUID()}.jpg`;

    const created = await listingService.createListing(
      { userId: VERIFIED_SUPPLIER_ID, role: "pemasok" },
      {
        category: "bahan_sisa_produksi",
        listingType: "paid",
        title: "Kain Perca Katun 30s",
        description: "Sisa potongan kain katun bersih siap digunakan.",
        stockQuantity: 15,
        unit: "kg",
        pricePerUnit: 12_000,
        regencyId: REGENCY_ID,
        districtId: DISTRICT_ID,
        photos: [
          {
            storageKey: photoKey,
            mimeType: "image/jpeg",
            sizeBytes: 123_456,
          },
        ],
      },
    );

    expect(created.status).toBe("active");
    expect(created.pricePerUnit).toBe(12_000);
    expect(created.photos).toHaveLength(1);
    expect(created.photos[0]?.storageKey).toBe(photoKey);

    const prisma = getTestPrisma();

    const persisted = await prisma.listing.findUnique({
      where: { id: created.id },
      include: { photos: true },
    });

    expect(persisted).not.toBeNull();
    expect(persisted?.supplierUserId).toBe(VERIFIED_SUPPLIER_ID);
    expect(persisted?.photos).toHaveLength(1);
  });

  it("blocks an unverified supplier from creating a listing (SR-060)", async () => {
    await expect(
      listingService.createListing(
        { userId: PENDING_SUPPLIER_ID, role: "pemasok" },
        {
          category: "barang_berlebih",
          listingType: "free",
          title: "Kardus Bekas Kemasan",
          description: "Kardus bekas kondisi rapi untuk keperluan packing.",
          stockQuantity: 10,
          unit: "ikat",
          pricePerUnit: null,
          regencyId: REGENCY_ID,
          districtId: DISTRICT_ID,
          photos: [
            {
              storageKey: `listings/${randomUUID()}.png`,
              mimeType: "image/png",
              sizeBytes: 90_000,
            },
          ],
        },
      ),
    ).rejects.toThrow(DomainError);
  });
});
