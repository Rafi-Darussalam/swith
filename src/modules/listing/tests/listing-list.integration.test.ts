import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  disconnectTestPrisma,
  getTestPrisma,
} from "../../../../test/helpers/db";
import { listingService } from "../listing-service";

const RUN_TAG = randomUUID().slice(0, 8);
const REGENCY_ID = `llr-${RUN_TAG}`;
const DISTRICT_ID = `lld-${RUN_TAG}`;
const SUPPLIER_A_ID = `int-supa-${RUN_TAG}`;
const SUPPLIER_B_ID = `int-supb-${RUN_TAG}`;
const UNVERIFIED_SUPPLIER_ID = `int-usup-${RUN_TAG}`;
const REQUESTER_ID = `int-llreq-${RUN_TAG}`;

const createVerifiedSupplier = async (
  userId: string,
  businessName: string
) => {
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

describe("Supplier My Listings & Ownership (integration)", () => {
  let supplierAActiveId = "";
  let supplierBActiveId = "";

  beforeAll(async () => {
    const prisma = getTestPrisma();

    await prisma.regency.create({
      data: {
        id: REGENCY_ID,
        name: `My Listing Regency ${RUN_TAG}`,
        isActive: true,
        districts: {
          create: {
            id: DISTRICT_ID,
            name: `My Listing District ${RUN_TAG}`,
            isActive: true,
          },
        },
      },
    });

    await prisma.user.createMany({
      data: [
        {
          id: SUPPLIER_A_ID,
          name: "Pemasok A",
          email: `supa-${RUN_TAG}@example.test`,
          role: "pemasok",
        },
        {
          id: SUPPLIER_B_ID,
          name: "Pemasok B",
          email: `supb-${RUN_TAG}@example.test`,
          role: "pemasok",
        },
        {
          id: UNVERIFIED_SUPPLIER_ID,
          name: "Pemasok Pending",
          email: `usup-${RUN_TAG}@example.test`,
          role: "pemasok",
        },
        {
          id: REQUESTER_ID,
          name: "Peminta",
          email: `llreq-${RUN_TAG}@example.test`,
          role: "peminta",
        },
      ],
    });

    await createVerifiedSupplier(SUPPLIER_A_ID, "CV Tekstil A");
    await createVerifiedSupplier(SUPPLIER_B_ID, "CV Tekstil B");

    await prisma.supplierProfile.create({
      data: {
        userId: UNVERIFIED_SUPPLIER_ID,
        verificationStatus: "pending",
      },
    });

    const createdA1 = await prisma.listing.create({
      data: {
        supplierUserId: SUPPLIER_A_ID,
        category: "bahan_sisa_produksi",
        listingType: "paid",
        title: "Kain Perca Aktif A",
        description: "Kain sisa produksi aktif siap diolah.",
        stockQuantity: 12,
        unit: "kg",
        pricePerUnit: BigInt(15_000),
        regencyId: REGENCY_ID,
        districtId: DISTRICT_ID,
        status: "active",
        photos: {
          create: {
            storageKey: `listings/${randomUUID()}.jpg`,
            mimeType: "image/jpeg",
            sizeBytes: 100_000,
            sortOrder: 1,
          },
        },
      },
    });
    supplierAActiveId = createdA1.id;

    await prisma.listing.create({
      data: {
        supplierUserId: SUPPLIER_A_ID,
        category: "barang_berlebih",
        listingType: "free",
        title: "Kardus Habis A",
        description: "Kardus kemasan gratis yang stoknya sudah habis.",
        stockQuantity: 0,
        unit: "ikat",
        pricePerUnit: null,
        regencyId: REGENCY_ID,
        districtId: DISTRICT_ID,
        status: "out_of_stock",
      },
    });

    await prisma.listing.create({
      data: {
        supplierUserId: SUPPLIER_A_ID,
        category: "barang_bekas_layak_pakai",
        listingType: "paid",
        title: "Palet Kayu Ditutup A",
        description: "Palet kayu bekas yang sudah ditutup pemasok.",
        stockQuantity: 4,
        unit: "unit",
        pricePerUnit: BigInt(45_000),
        regencyId: REGENCY_ID,
        districtId: DISTRICT_ID,
        status: "closed",
        closedAt: new Date(),
      },
    });

    const createdB1 = await prisma.listing.create({
      data: {
        supplierUserId: SUPPLIER_B_ID,
        category: "bahan_sisa_produksi",
        listingType: "paid",
        title: "Benang Sisa B",
        description: "Sisa benang jahit milik Pemasok B.",
        stockQuantity: 8,
        unit: "roll",
        pricePerUnit: BigInt(9000),
        regencyId: REGENCY_ID,
        districtId: DISTRICT_ID,
        status: "active",
      },
    });
    supplierBActiveId = createdB1.id;
  });

  afterAll(async () => {
    const prisma = getTestPrisma();

    await prisma.listing.deleteMany({
      where: {
        supplierUserId: { in: [SUPPLIER_A_ID, SUPPLIER_B_ID] },
      },
    });

    await prisma.supplierProfile.updateMany({
      where: { userId: { in: [SUPPLIER_A_ID, SUPPLIER_B_ID] } },
      data: { activeSubmissionId: null },
    });

    await prisma.user.deleteMany({
      where: {
        id: {
          in: [
            SUPPLIER_A_ID,
            SUPPLIER_B_ID,
            UNVERIFIED_SUPPLIER_ID,
            REQUESTER_ID,
          ],
        },
      },
    });

    await prisma.district.deleteMany({ where: { id: DISTRICT_ID } });
    await prisma.regency.deleteMany({ where: { id: REGENCY_ID } });

    await disconnectTestPrisma();
  });

  it("returns all listings across statuses for the owner only", async () => {
    const listingsA = await listingService.listSupplierListings({
      userId: SUPPLIER_A_ID,
      role: "pemasok",
    });

    expect(listingsA).toHaveLength(3);
    expect(listingsA.map((item) => item.status).toSorted()).toEqual([
      "active",
      "closed",
      "out_of_stock",
    ]);
    expect(listingsA.some((item) => item.id === supplierBActiveId)).toBe(false);

    const activeItem = listingsA.find((item) => item.id === supplierAActiveId);
    expect(activeItem?.stockQuantity).toBe(12);
    expect(activeItem?.thumbnailUrl).not.toBeNull();
  });

  it("allows owner to read own listing detail and blocks other supplier (SR-060)", async () => {
    const ownDetail = await listingService.getSupplierListingById(
      { userId: SUPPLIER_A_ID, role: "pemasok" },
      supplierAActiveId
    );

    expect(ownDetail.id).toBe(supplierAActiveId);
    expect(ownDetail.photos).toHaveLength(1);

    await expect(
      listingService.getSupplierListingById(
        { userId: SUPPLIER_B_ID, role: "pemasok" },
        supplierAActiveId
      )
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      httpStatus: 403,
    });
  });

  it("blocks unverified supplier and requester from listing supplier items (SR-060)", async () => {
    await expect(
      listingService.listSupplierListings({
        userId: UNVERIFIED_SUPPLIER_ID,
        role: "pemasok",
      })
    ).rejects.toMatchObject({
      code: "SUPPLIER_UNVERIFIED",
      httpStatus: 403,
    });

    await expect(
      listingService.listSupplierListings({
        userId: REQUESTER_ID,
        role: "peminta",
      })
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      httpStatus: 403,
    });
  });
});
