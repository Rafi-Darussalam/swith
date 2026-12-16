import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { DomainError } from "@/lib/errors";

import {
  disconnectTestPrisma,
  getTestPrisma,
} from "../../../../test/helpers/db";
import { freeRequestContactService } from "..";

const RUN_TAG = randomUUID().slice(0, 8);
const SUPPLIER_USER_ID = `contact-sup-${RUN_TAG}`;
const REQUESTER_USER_ID = `contact-req-${RUN_TAG}`;
const OTHER_SUPPLIER_USER_ID = `contact-other-sup-${RUN_TAG}`;
const OTHER_REQUESTER_USER_ID = `contact-other-req-${RUN_TAG}`;
const ADMIN_USER_ID = `contact-admin-${RUN_TAG}`;
const REGENCY_ID = `cr-${RUN_TAG}`;
const DISTRICT_ID = `cd-${RUN_TAG}`;
const LISTING_ID = randomUUID();

let approvedRequestId = "";
let cancelledRequestId = "";

const createSupplierSubmission = async (
  supplierProfileId: string,
  businessName: string,
  whatsappNumber: string,
) => {
  const prisma = getTestPrisma();

  return await prisma.supplierProfileSubmission.create({
    data: {
      supplierProfileId,
      submissionType: "initial",
      businessName,
      businessType: "pabrik",
      regencyId: REGENCY_ID,
      districtId: DISTRICT_ID,
      whatsappNumber,
      payoutChannel: "bank",
      payoutAccountNumber: "0000000000",
      payoutAccountHolder: "Integration Test",
      status: "approved",
      reviewedAt: new Date(),
    },
  });
};

const createFreeRequest = async (
  requesterUserId: string,
  status: "approved" | "cancelled_by_supplier",
) => {
  const prisma = getTestPrisma();
  const now = new Date();

  return await prisma.freeRequest.create({
    data: {
      listingId: LISTING_ID,
      supplierUserId: SUPPLIER_USER_ID,
      requesterUserId,
      quantity: 2,
      note: null,
      listingTitleSnapshot: "Contact integration fixture",
      listingUnitSnapshot: "pcs",
      requesterNameSnapshot: "UMKM Snapshot Contact",
      requesterTypeSnapshot: "umkm",
      requesterRegencyNameSnapshot: `Contact Regency ${RUN_TAG}`,
      requesterDistrictNameSnapshot: `Contact District ${RUN_TAG}`,
      requesterWhatsappSnapshot: "6283333333333",
      status,
      expiresAt: new Date(now.getTime() + 24 * 60 * 60 * 1000),
      decidedAt: now,
      createdAt: now,
      updatedAt: now,
    },
  });
};

describe("Free Request contact (integration, US503, SR-050, SR-051)", () => {
  beforeAll(async () => {
    const prisma = getTestPrisma();

    await prisma.regency.create({
      data: {
        id: REGENCY_ID,
        name: `Contact Regency ${RUN_TAG}`,
        districts: {
          create: {
            id: DISTRICT_ID,
            name: `Contact District ${RUN_TAG}`,
          },
        },
      },
    });

    await prisma.user.createMany({
      data: [
        {
          id: SUPPLIER_USER_ID,
          name: "Contact Supplier",
          email: `contact-supplier-${RUN_TAG}@example.test`,
          role: "pemasok",
        },
        {
          id: REQUESTER_USER_ID,
          name: "Contact Requester",
          email: `contact-requester-${RUN_TAG}@example.test`,
          role: "peminta",
        },
        {
          id: OTHER_SUPPLIER_USER_ID,
          name: "Other Contact Supplier",
          email: `contact-other-supplier-${RUN_TAG}@example.test`,
          role: "pemasok",
        },
        {
          id: OTHER_REQUESTER_USER_ID,
          name: "Other Contact Requester",
          email: `contact-other-requester-${RUN_TAG}@example.test`,
          role: "peminta",
        },
        {
          id: ADMIN_USER_ID,
          name: "Contact Admin",
          email: `contact-admin-${RUN_TAG}@example.test`,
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

    await createSupplierSubmission(
      supplierProfile.id,
      "CV Konveksi Previous Profile",
      "6280000000000",
    );

    const activeSubmission = await createSupplierSubmission(
      supplierProfile.id,
      "CV Konveksi Active Profile",
      "6281111111111",
    );

    await prisma.supplierProfile.update({
      where: { userId: SUPPLIER_USER_ID },
      data: { activeSubmissionId: activeSubmission.id },
    });

    await prisma.listing.create({
      data: {
        id: LISTING_ID,
        supplierUserId: SUPPLIER_USER_ID,
        category: "barang_berlebih",
        listingType: "free",
        title: "Contact integration fixture",
        description: "Fixture for approved free-request contact access.",
        stockQuantity: 10,
        unit: "pcs",
        pricePerUnit: null,
        regencyId: REGENCY_ID,
        districtId: DISTRICT_ID,
        status: "active",
      },
    });

    await prisma.requesterProfile.create({
      data: {
        userId: REQUESTER_USER_ID,
        name: "Current Requester Profile",
        requesterType: "umkm",
        regencyId: REGENCY_ID,
        districtId: DISTRICT_ID,
        whatsappNumber: "6287777777777",
      },
    });

    const approved = await createFreeRequest(
      REQUESTER_USER_ID,
      "approved",
    );
    approvedRequestId = approved.id;

    const cancelled = await createFreeRequest(
      OTHER_REQUESTER_USER_ID,
      "cancelled_by_supplier",
    );
    cancelledRequestId = cancelled.id;
  });

  afterAll(async () => {
    const prisma = getTestPrisma();

    await prisma.supplierProfile.updateMany({
      where: { userId: SUPPLIER_USER_ID },
      data: { activeSubmissionId: null },
    });

    await prisma.freeRequest.deleteMany({
      where: { id: { in: [approvedRequestId, cancelledRequestId] } },
    });
    await prisma.listing.deleteMany({ where: { id: LISTING_ID } });
    await prisma.user.deleteMany({
      where: {
        id: {
          in: [
            SUPPLIER_USER_ID,
            REQUESTER_USER_ID,
            OTHER_SUPPLIER_USER_ID,
            OTHER_REQUESTER_USER_ID,
            ADMIN_USER_ID,
          ],
        },
      },
    });
    await prisma.district.deleteMany({ where: { id: DISTRICT_ID } });
    await prisma.regency.deleteMany({ where: { id: REGENCY_ID } });

    await disconnectTestPrisma();
  });

  it("returns the active supplier submission contact to the owning requester", async () => {
    await expect(
      freeRequestContactService.getFreeRequestContact(
        { userId: REQUESTER_USER_ID, role: "peminta" },
        approvedRequestId,
        "integration-contact-requester",
      ),
    ).resolves.toEqual({
      counterpartyName: "CV Konveksi Active Profile",
      whatsappNumber: "6281111111111",
      whatsappUrl:
        "https://wa.me/6281111111111?text=Halo%2C%20saya%20ingin%20koordinasi%20pengambilan%20barang%20melalui%20Swith.",
    });
  });

  it("returns requester snapshot contact to the owning supplier", async () => {
    const result = await freeRequestContactService.getFreeRequestContact(
      { userId: SUPPLIER_USER_ID, role: "pemasok" },
      approvedRequestId,
      "integration-contact-supplier",
    );

    expect(result).toEqual({
      counterpartyName: "UMKM Snapshot Contact",
      whatsappNumber: "6283333333333",
      whatsappUrl:
        "https://wa.me/6283333333333?text=Halo%2C%20saya%20ingin%20koordinasi%20pengambilan%20barang%20melalui%20Swith.",
    });
    expect(result.whatsappNumber).not.toBe("6287777777777");
  });

  it("hides contact from other requesters and suppliers with the same not-found response", async () => {
    const actors = [
      { userId: OTHER_REQUESTER_USER_ID, role: "peminta" as const },
      { userId: OTHER_SUPPLIER_USER_ID, role: "pemasok" as const },
    ];

    for (const actor of actors) {
      await expect(
        freeRequestContactService.getFreeRequestContact(
          actor,
          approvedRequestId,
          `integration-contact-denied-${actor.role}`,
        ),
      ).rejects.toMatchObject({
        code: "NOT_FOUND",
        httpStatus: 404,
      });
    }
  });

  it("denies Admin before attempting any contact lookup", async () => {
    await expect(
      freeRequestContactService.getFreeRequestContact(
        { userId: ADMIN_USER_ID, role: "admin" },
        approvedRequestId,
        "integration-contact-admin",
      ),
    ).rejects.toBeInstanceOf(DomainError);

    await expect(
      freeRequestContactService.getFreeRequestContact(
        { userId: ADMIN_USER_ID, role: "admin" },
        approvedRequestId,
        "integration-contact-admin-again",
      ),
    ).rejects.toMatchObject({ code: "FORBIDDEN", httpStatus: 403 });
  });

  it("does not return contacts after supplier cancellation", async () => {
    await expect(
      freeRequestContactService.getFreeRequestContact(
        { userId: OTHER_REQUESTER_USER_ID, role: "peminta" },
        cancelledRequestId,
        "integration-contact-cancelled",
      ),
    ).rejects.toMatchObject({
      code: "INVALID_STATE_TRANSITION",
      httpStatus: 409,
    });
  });
});
