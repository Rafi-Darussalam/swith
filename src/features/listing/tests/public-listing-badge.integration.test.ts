import { randomUUID } from "node:crypto";

import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import {
  disconnectTestPrisma,
  getTestPrisma,
} from "../../../../test/helpers/db";
import { GET as getPublicListingDetail } from "@/app/api/v1/listings/[id]/route";
import { GET as getPublicListings } from "@/app/api/v1/listings/route";

vi.mock("next/server", async (importOriginal) => {
  const original = await importOriginal<typeof import("next/server")>();

  return {
    ...original,
    connection: vi.fn().mockResolvedValue(undefined),
  };
});

const RUN_TAG = randomUUID().slice(0, 8);
const REGENCY_ID = "us303-r-" + RUN_TAG;
const DISTRICT_ID = "us303-d-" + RUN_TAG;

const SUPPLIER_IDS = {
  verified: "us303-v-" + RUN_TAG,
  pending: "us303-p-" + RUN_TAG,
  rejected: "us303-x-" + RUN_TAG,
  revised: "us303-rv-" + RUN_TAG,
} as const;

type SupplierCase = keyof typeof SUPPLIER_IDS;

const PRIVATE_WHATSAPP = "6281999000001";
const PRIVATE_STORAGE_KEY = "private-verification/us303-" + RUN_TAG + ".pdf";
const PRIVATE_PAYOUT_CHANNEL = "private-payout-channel-" + RUN_TAG;
const PRIVATE_PAYOUT_ACCOUNT = "private-payout-account-" + RUN_TAG;
const PRIVATE_PAYOUT_HOLDER = "private-payout-holder-" + RUN_TAG;
let privateVerificationFileId: string | null = null;
const PENDING_REVISION_BUSINESS_NAME = "CV Pending Revision " + RUN_TAG;
const ACTIVE_REVISION_BUSINESS_NAME = "CV Active Profile " + RUN_TAG;

const VERIFICATION_STATUS_BY_SUBMISSION_STATUS = {
  pending: "pending",
  approved: "verified",
  rejected: "rejected",
} as const;

const EXPECTED_BUSINESS_NAMES: Record<SupplierCase, string> = {
  verified: "CV Verified " + RUN_TAG,
  pending: "",
  rejected: "",
  revised: ACTIVE_REVISION_BUSINESS_NAME,
};

const publicSupplierSchema = z.strictObject({
  businessName: z.string(),
  businessType: z.enum(["pabrik", "toko", "bengkel", "lainnya"]),
  isVerified: z.boolean(),
});

const publicListingSchema = z.strictObject({
  id: z.uuid(),
  title: z.string(),
  category: z.enum([
    "bahan_sisa_produksi",
    "barang_berlebih",
    "barang_bekas_layak_pakai",
  ]),
  listingType: z.enum(["paid", "free"]),
  stockQuantity: z.number().int(),
  unit: z.string(),
  pricePerUnit: z.number().nullable(),
  location: z.strictObject({
    regencyName: z.string(),
    districtName: z.string(),
  }),
  thumbnailUrl: z.string().nullable(),
  supplier: publicSupplierSchema,
});

const publicListingsResponseSchema = z.strictObject({
  data: z.array(publicListingSchema),
  meta: z.strictObject({
    limit: z.number().int().min(1).max(30),
    hasNextPage: z.boolean(),
    nextCursor: z.string().nullable(),
  }),
});

const publicListingDetailSchema = z.strictObject({
  id: z.uuid(),
  title: z.string(),
  category: z.enum([
    "bahan_sisa_produksi",
    "barang_berlebih",
    "barang_bekas_layak_pakai",
  ]),
  listingType: z.enum(["paid", "free"]),
  description: z.string(),
  stockQuantity: z.number().int(),
  unit: z.string(),
  pricePerUnit: z.number().nullable(),
  location: z.strictObject({
    regencyName: z.string(),
    districtName: z.string(),
  }),
  photos: z.array(z.string()),
  supplier: z.strictObject({
    businessName: z.string(),
    businessType: z.enum(["pabrik", "toko", "bengkel", "lainnya"]),
    regencyName: z.string(),
    districtName: z.string(),
    isVerified: z.boolean(),
  }),
});

const publicListingDetailResponseSchema = z.strictObject({
  data: publicListingDetailSchema,
});

const createListingsRequest = () =>
  new NextRequest(
    "http://localhost:3000/api/v1/listings?regencyId=" +
      REGENCY_ID +
      "&limit=30",
  );

const createListingDetailRequest = (id: string) =>
  new NextRequest("http://localhost:3000/api/v1/listings/" + id);

const assertNoPrivateSupplierData = (responseBody: unknown) => {
  const serialized = JSON.stringify(responseBody);

  for (const privateValue of [
    PRIVATE_WHATSAPP,
    PRIVATE_STORAGE_KEY,
    PRIVATE_PAYOUT_CHANNEL,
    PRIVATE_PAYOUT_ACCOUNT,
    PRIVATE_PAYOUT_HOLDER,
    ...(privateVerificationFileId === null ? [] : [privateVerificationFileId]),
    PENDING_REVISION_BUSINESS_NAME,
  ]) {
    expect(serialized).not.toContain(privateValue);
  }
};

describe("Public supplier verification badge (US303 integration)", () => {
  let revisedProfileId = "";

  const listingIds: Record<SupplierCase, string> = {
    verified: "",
    pending: "",
    rejected: "",
    revised: "",
  };

  beforeAll(async () => {
    const prisma = getTestPrisma();

    await prisma.regency.create({
      data: {
        id: REGENCY_ID,
        name: "US303 Regency " + RUN_TAG,
        isActive: true,
        districts: {
          create: {
            id: DISTRICT_ID,
            name: "US303 District " + RUN_TAG,
            isActive: true,
          },
        },
      },
    });

    await prisma.user.createMany({
      data: Object.entries(SUPPLIER_IDS).map(([key, userId]) => ({
        id: userId,
        name: "US303 Supplier " + key,
        email: "us303-" + key + "-" + RUN_TAG + "@example.test",
        role: "pemasok" as const,
      })),
    });

    const createInitialSubmission = async (
      userId: string,
      businessName: string,
      status: "pending" | "approved" | "rejected",
    ) => {
      const profile = await prisma.supplierProfile.create({
        data: {
          userId,
          verificationStatus: VERIFICATION_STATUS_BY_SUBMISSION_STATUS[status],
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
          whatsappNumber: PRIVATE_WHATSAPP,
          payoutChannel: PRIVATE_PAYOUT_CHANNEL,
          payoutAccountNumber: PRIVATE_PAYOUT_ACCOUNT,
          payoutAccountHolder: PRIVATE_PAYOUT_HOLDER,
          status,
        },
      });

      if (status === "approved") {
        await prisma.supplierProfile.update({
          where: { id: profile.id },
          data: { activeSubmissionId: submission.id },
        });
      }

      return profile;
    };

    await createInitialSubmission(
      SUPPLIER_IDS.verified,
      "CV Verified " + RUN_TAG,
      "approved",
    );
    await createInitialSubmission(
      SUPPLIER_IDS.pending,
      "CV Pending " + RUN_TAG,
      "pending",
    );
    await createInitialSubmission(
      SUPPLIER_IDS.rejected,
      "CV Rejected " + RUN_TAG,
      "rejected",
    );

    const revisedProfile = await createInitialSubmission(
      SUPPLIER_IDS.revised,
      ACTIVE_REVISION_BUSINESS_NAME,
      "approved",
    );
    revisedProfileId = revisedProfile.id;

    const revisionFile = await prisma.verificationFile.create({
      data: {
        ownerUserId: SUPPLIER_IDS.revised,
        storageKey: PRIVATE_STORAGE_KEY,
        mimeType: "application/pdf",
        sizeBytes: 120_000,
        sha256Hash: "a".repeat(64),
      },
    });

    privateVerificationFileId = revisionFile.id;

    await prisma.supplierProfileSubmission.create({
      data: {
        supplierProfileId: revisedProfile.id,
        submissionType: "revision",
        businessName: PENDING_REVISION_BUSINESS_NAME,
        businessType: "toko",
        regencyId: REGENCY_ID,
        districtId: DISTRICT_ID,
        whatsappNumber: PRIVATE_WHATSAPP,
        payoutChannel: PRIVATE_PAYOUT_CHANNEL,
        payoutAccountNumber: PRIVATE_PAYOUT_ACCOUNT,
        payoutAccountHolder: PRIVATE_PAYOUT_HOLDER,
        status: "pending",
        files: {
          create: {
            fileId: revisionFile.id,
            sortOrder: 1,
          },
        },
      },
    });

    for (const [key, userId] of Object.entries(SUPPLIER_IDS) as [
      SupplierCase,
      string,
    ][]) {
      const listing = await prisma.listing.create({
        data: {
          supplierUserId: userId,
          category: "bahan_sisa_produksi",
          listingType: "paid",
          title: "US303 Listing " + key + " " + RUN_TAG,
          description:
            "Public listing fixture for supplier badge verification.",
          stockQuantity: 12,
          unit: "kg",
          pricePerUnit: BigInt(15_000),
          regencyId: REGENCY_ID,
          districtId: DISTRICT_ID,
          status: "active",
        },
      });

      listingIds[key] = listing.id;
    }
  });

  afterAll(async () => {
    const prisma = getTestPrisma();

    await prisma.listing.deleteMany({
      where: {
        supplierUserId: { in: Object.values(SUPPLIER_IDS) },
      },
    });

    await prisma.supplierProfile.updateMany({
      where: { userId: { in: Object.values(SUPPLIER_IDS) } },
      data: { activeSubmissionId: null },
    });

    await prisma.user.deleteMany({
      where: { id: { in: Object.values(SUPPLIER_IDS) } },
    });

    await prisma.district.deleteMany({ where: { id: DISTRICT_ID } });
    await prisma.regency.deleteMany({ where: { id: REGENCY_ID } });

    await disconnectTestPrisma();
  });

  it("keeps the approved active profile verified while a revision is pending", async () => {
    const prisma = getTestPrisma();
    const profile = await prisma.supplierProfile.findUnique({
      where: { id: revisedProfileId },
      select: {
        verificationStatus: true,
        activeSubmissionId: true,
        activeSubmission: { select: { businessName: true } },
        submissions: {
          where: { submissionType: "revision" },
          select: { status: true, businessName: true },
        },
      },
    });

    expect(profile?.verificationStatus).toBe("verified");
    expect(profile?.activeSubmissionId).not.toBeNull();
    expect(profile?.activeSubmission?.businessName).toBe(
      ACTIVE_REVISION_BUSINESS_NAME,
    );
    expect(profile?.submissions).toEqual([
      { status: "pending", businessName: PENDING_REVISION_BUSINESS_NAME },
    ]);
  });

  it("returns server-computed boolean verification status in public listings", async () => {
    const response = await getPublicListings(createListingsRequest());
    const body = publicListingsResponseSchema.parse(await response.json());

    expect(response.status).toBe(200);
    expect(body.data).toHaveLength(4);

    const expectedStatuses: Record<SupplierCase, boolean> = {
      verified: true,
      pending: false,
      rejected: false,
      revised: true,
    };

    for (const [key, expectedStatus] of Object.entries(expectedStatuses) as [
      SupplierCase,
      boolean,
    ][]) {
      const listing = body.data.find((item) => item.id === listingIds[key]);

      expect(listing).toBeDefined();
      expect(typeof listing?.supplier.isVerified).toBe("boolean");
      expect(listing?.supplier.isVerified).toBe(expectedStatus);
    }

    const revisedListing = body.data.find(
      (item) => item.id === listingIds.revised,
    );

    expect(revisedListing?.supplier.businessName).toBe(
      ACTIVE_REVISION_BUSINESS_NAME,
    );

    assertNoPrivateSupplierData(body);
  });

  it("returns public listing details with consistent verified and unverified status", async () => {
    const listingsResponse = await getPublicListings(createListingsRequest());
    const listingsBody = publicListingsResponseSchema.parse(
      await listingsResponse.json(),
    );
    const expectedStatuses: Record<SupplierCase, boolean> = {
      verified: true,
      pending: false,
      rejected: false,
      revised: true,
    };

    for (const [key, expectedStatus] of Object.entries(expectedStatuses) as [
      SupplierCase,
      boolean,
    ][]) {
      const response = await getPublicListingDetail(
        createListingDetailRequest(listingIds[key]),
        { params: Promise.resolve({ id: listingIds[key] }) },
      );
      const body = publicListingDetailResponseSchema.parse(
        await response.json(),
      );

      expect(response.status).toBe(200);
      expect(typeof body.data.supplier.isVerified).toBe("boolean");
      expect(body.data.supplier.isVerified).toBe(expectedStatus);

      const matchingListing = listingsBody.data.find(
        (item) => item.id === listingIds[key],
      );
      expect(matchingListing).toBeDefined();
      expect(body.data.supplier.businessName).toBe(
        matchingListing?.supplier.businessName,
      );
      expect(body.data.supplier.businessType).toBe(
        matchingListing?.supplier.businessType,
      );
      expect(body.data.supplier.isVerified).toBe(
        matchingListing?.supplier.isVerified,
      );
      expect(body.data.supplier.businessName).toBe(
        EXPECTED_BUSINESS_NAMES[key],
      );

      if (key === "revised") {
        expect(body.data.supplier.businessType).toBe("pabrik");
        expect(body.data.supplier.regencyName).toBe("US303 Regency " + RUN_TAG);
        expect(body.data.supplier.districtName).toBe(
          "US303 District " + RUN_TAG,
        );
      }

      assertNoPrivateSupplierData(body);
    }
  });
});
