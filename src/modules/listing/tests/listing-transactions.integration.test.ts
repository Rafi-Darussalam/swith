import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { DomainError } from "@/lib/errors";
import { hashIdentifier } from "@/lib/logger";

import {
  disconnectTestPrisma,
  getTestPrisma,
} from "../../../../test/helpers/db";
import { listingService } from "../listing-service";
import { listingTransactionService } from "../listing-transaction-service";

const RUN_TAG = randomUUID().slice(0, 8);
const REGENCY_ID = "tr-" + RUN_TAG;
const DISTRICT_ID = "td-" + RUN_TAG;
const SUPPLIER_ID = "int-tsup-" + RUN_TAG;
const REQUESTER_ID = "int-treq-" + RUN_TAG;
const SECOND_REQUESTER_ID = "int-treq2-" + RUN_TAG;
const REQUESTER_IDS = [REQUESTER_ID, SECOND_REQUESTER_ID];

const createRequesterProfile = async (
  prisma: ReturnType<typeof getTestPrisma>,
  userId: string,
  name: string,
) => {
  await prisma.requesterProfile.create({
    data: {
      userId,
      name,
      requesterType: "umkm",
      regencyId: REGENCY_ID,
      districtId: DISTRICT_ID,
      whatsappNumber: "081234567890",
    },
  });
};

const createListing = async (
  listingType: "paid" | "free",
  stockQuantity: number,
) =>
  await listingService.createListing(
    { userId: SUPPLIER_ID, role: "pemasok" },
    {
      category: "bahan_sisa_produksi",
      listingType,
      title: "Integration " + listingType + " " + randomUUID().slice(0, 6),
      description: "Barang integrasi untuk pengujian transaksi backend.",
      stockQuantity,
      unit: "kg",
      pricePerUnit: listingType === "paid" ? 12_000 : null,
      regencyId: REGENCY_ID,
      districtId: DISTRICT_ID,
      photos: [
        {
          storageKey: "listings/integration-" + randomUUID() + ".jpg",
          mimeType: "image/jpeg",
          sizeBytes: 123_456,
        },
      ],
    },
  );

describe("Listing transactions (integration)", () => {
  beforeAll(async () => {
    const prisma = getTestPrisma();

    await prisma.regency.create({
      data: {
        id: REGENCY_ID,
        name: "Transaction Regency " + RUN_TAG,
        isActive: true,
        districts: {
          create: {
            id: DISTRICT_ID,
            name: "Transaction District " + RUN_TAG,
            isActive: true,
          },
        },
      },
    });

    await prisma.user.createMany({
      data: [
        {
          id: SUPPLIER_ID,
          name: "Transaction Supplier",
          email: "tsup-" + RUN_TAG + "@example.test",
          role: "pemasok",
        },
        {
          id: REQUESTER_ID,
          name: "Transaction Requester",
          email: "treq-" + RUN_TAG + "@example.test",
          role: "peminta",
        },
        {
          id: SECOND_REQUESTER_ID,
          name: "Second Transaction Requester",
          email: "treq2-" + RUN_TAG + "@example.test",
          role: "peminta",
        },
      ],
    });

    const supplierProfile = await prisma.supplierProfile.create({
      data: {
        userId: SUPPLIER_ID,
        verificationStatus: "verified",
      },
    });

    const activeSubmission = await prisma.supplierProfileSubmission.create({
      data: {
        supplierProfileId: supplierProfile.id,
        submissionType: "initial",
        businessName: "CV Transaction Test",
        businessType: "pabrik",
        regencyId: REGENCY_ID,
        districtId: DISTRICT_ID,
        whatsappNumber: "6281234567890",
        payoutChannel: "bank",
        payoutAccountNumber: "0000000000",
        payoutAccountHolder: "CV Transaction Test",
        status: "approved",
      },
    });

    await prisma.supplierProfile.update({
      where: { id: supplierProfile.id },
      data: { activeSubmissionId: activeSubmission.id },
    });

    await createRequesterProfile(prisma, REQUESTER_ID, "Requester One");
    await createRequesterProfile(
      prisma,
      SECOND_REQUESTER_ID,
      "Requester Two",
    );
  });

  afterAll(async () => {
    const prisma = getTestPrisma();

    await prisma.freeRequest.deleteMany({
      where: { requesterUserId: { in: REQUESTER_IDS } },
    });
    await prisma.order.deleteMany({
      where: { requesterUserId: { in: REQUESTER_IDS } },
    });
    await prisma.notification.deleteMany({
      where: { recipientUserId: { in: [SUPPLIER_ID, ...REQUESTER_IDS] } },
    });
    await prisma.listing.deleteMany({
      where: { supplierUserId: SUPPLIER_ID },
    });
    await prisma.supplierProfile.updateMany({
      where: { userId: SUPPLIER_ID },
      data: { activeSubmissionId: null },
    });
    await prisma.user.deleteMany({
      where: { id: { in: [SUPPLIER_ID, ...REQUESTER_IDS] } },
    });
    await prisma.district.deleteMany({ where: { id: DISTRICT_ID } });
    await prisma.regency.deleteMany({ where: { id: REGENCY_ID } });
    await prisma.rateLimitBucket.deleteMany({
      where: {
        bucketKey: {
          startsWith:
            "free-request:user:" + hashIdentifier(REQUESTER_ID),
        },
      },
    });

    const { prisma: applicationPrisma } = await import("@/lib/prisma");
    await applicationPrisma.$disconnect();
    await disconnectTestPrisma();
  });

  it("creates a paid order using server price and decrements stock atomically", async () => {
    const listing = await createListing("paid", 5);

    const result = await listingTransactionService.createOrder(
      { userId: REQUESTER_ID, role: "peminta" },
      {
        listingId: listing.id,
        quantity: 2,
        expectedUnitPrice: 12_000,
      },
    );

    const prisma = getTestPrisma();
    const order = await prisma.order.findUnique({
      where: { id: result.id },
    });
    const updatedListing = await prisma.listing.findUnique({
      where: { id: listing.id },
    });

    expect(result.status).toBe("pending_payment");
    expect(result.totalAmount).toBe("24000");
    expect(result.remainingStock).toBe(3);
    expect(order?.unitPriceSnapshot).toBe(BigInt(12_000));
    expect(order?.totalAmount).toBe(BigInt(24_000));
    expect(order?.requesterWhatsappSnapshot).toBe("6281234567890");
    expect(updatedListing?.stockQuantity).toBe(3);
    expect(updatedListing?.status).toBe("active");
  });

  it("rejects a stale expected price without changing stock", async () => {
    const listing = await createListing("paid", 4);

    await expect(
      listingTransactionService.createOrder(
        { userId: REQUESTER_ID, role: "peminta" },
        {
          listingId: listing.id,
          quantity: 1,
          expectedUnitPrice: 10_000,
        },
      ),
    ).rejects.toMatchObject({
      code: "PRICE_CHANGED",
      details: { currentUnitPrice: 12_000 },
    });

    const persisted = await getTestPrisma().listing.findUnique({
      where: { id: listing.id },
    });
    expect(persisted?.stockQuantity).toBe(4);
  });

  it("expires stale pending orders on the runtime fallback and restores their stock", async () => {
    const expiredListing = await createListing("paid", 2);

    const expiredOrder = await listingTransactionService.createOrder(
      { userId: REQUESTER_ID, role: "peminta" },
      {
        listingId: expiredListing.id,
        quantity: 2,
        expectedUnitPrice: 12_000,
      },
    );

    const prisma = getTestPrisma();
    await prisma.order.update({
      where: { id: expiredOrder.id },
      data: {
        paymentExpiresAt: new Date(Date.now() - 60_000),
      },
    });

    const nextListing = await createListing("paid", 3);
    await listingTransactionService.createOrder(
      { userId: REQUESTER_ID, role: "peminta" },
      {
        listingId: nextListing.id,
        quantity: 1,
        expectedUnitPrice: 12_000,
      },
    );

    const [persistedOrder, restoredListing] = await Promise.all([
      prisma.order.findUnique({ where: { id: expiredOrder.id } }),
      prisma.listing.findUnique({ where: { id: expiredListing.id } }),
    ]);

    expect(persistedOrder?.status).toBe("cancelled");
    expect(persistedOrder?.cancelReason).toBe("payment_expired");
    expect(restoredListing?.stockQuantity).toBe(2);
    expect(restoredListing?.status).toBe("active");
  });

  it("allows only one order when two requesters compete for the last unit", async () => {
    const listing = await createListing("paid", 1);

    const results = await Promise.allSettled([
      listingTransactionService.createOrder(
        { userId: REQUESTER_ID, role: "peminta" },
        {
          listingId: listing.id,
          quantity: 1,
          expectedUnitPrice: 12_000,
        },
      ),
      listingTransactionService.createOrder(
        { userId: SECOND_REQUESTER_ID, role: "peminta" },
        {
          listingId: listing.id,
          quantity: 1,
          expectedUnitPrice: 12_000,
        },
      ),
    ]);

    const successful = results.filter(
      (result) => result.status === "fulfilled",
    );
    const rejected = results.filter(
      (result) => result.status === "rejected",
    );

    expect(successful).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect((rejected[0] as PromiseRejectedResult).reason).toBeInstanceOf(
      DomainError,
    );
    expect(
      ((rejected[0] as PromiseRejectedResult).reason as DomainError).code,
    ).toBe("STOCK_INSUFFICIENT");

    const persisted = await getTestPrisma().listing.findUnique({
      where: { id: listing.id },
    });
    expect(persisted?.stockQuantity).toBe(0);
    expect(persisted?.status).toBe("out_of_stock");
  });

  it("creates a pending free request without decrementing listing stock", async () => {
    const listing = await createListing("free", 7);

    const result = await listingTransactionService.createFreeRequest(
      { userId: REQUESTER_ID, role: "peminta" },
      {
        listingId: listing.id,
        quantity: 3,
        note: "Ambil sore",
      },
      randomUUID(),
    );

    const prisma = getTestPrisma();
    const request = await prisma.freeRequest.findUnique({
      where: { id: result.id },
      include: { history: true },
    });
    const updatedListing = await prisma.listing.findUnique({
      where: { id: listing.id },
    });

    expect(result.status).toBe("pending");
    expect(request?.note).toBe("Ambil sore");
    expect(request?.requesterWhatsappSnapshot).toBe("6281234567890");
    expect(request?.history).toHaveLength(1);
    expect(request?.history[0]?.toStatus).toBe("pending");
    expect(updatedListing?.stockQuantity).toBe(7);
  });

  it("rejects a second pending request for the same listing and requester", async () => {
    const listing = await createListing("free", 7);

    await listingTransactionService.createFreeRequest(
      { userId: REQUESTER_ID, role: "peminta" },
      { listingId: listing.id, quantity: 1 },
      randomUUID(),
    );

    await expect(
      listingTransactionService.createFreeRequest(
        { userId: REQUESTER_ID, role: "peminta" },
        { listingId: listing.id, quantity: 1 },
        randomUUID(),
      ),
    ).rejects.toMatchObject({ code: "QUOTA_EXCEEDED" });
  });
});
