import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { DomainError } from "@/lib/errors";

import {
  disconnectTestPrisma,
  getTestPrisma,
} from "../../../../test/helpers/db";
import { profileService } from "../profile-service";
import type { ProfileActor } from "../profile-service";
import { verificationService } from "../verification-service";
import type { VerificationActor } from "../verification-service";

const INTEGRATION_TEST_TIMEOUT_MS = 20_000;
const RUN_TAG = randomUUID().slice(0, 8);
const REGENCY_ID = `t-${RUN_TAG}`;
const DISTRICT_ID = `d-${RUN_TAG}`;
const SUPPLIER_USER_ID = `int-sup-${RUN_TAG}`;
const OTHER_SUPPLIER_ID = `int-sup2-${RUN_TAG}`;
const REQUESTER_USER_ID = `int-req-${RUN_TAG}`;
const ADMIN_USER_ID = `int-adm-${RUN_TAG}`;
const SUPPLIER_FILE_ID = randomUUID();
const OTHER_FILE_ID = randomUUID();
const DUMMY_SHA256 = "a".repeat(64);

describe("Profile & Admin Verification (integration)", () => {
  beforeAll(async () => {
    const prisma = getTestPrisma();

    await prisma.regency.create({
      data: {
        id: REGENCY_ID,
        name: `Test Regency ${RUN_TAG}`,
        isActive: true,
        districts: {
          create: {
            id: DISTRICT_ID,
            name: `Test District ${RUN_TAG}`,
            isActive: true,
          },
        },
      },
    });

    await prisma.user.createMany({
      data: [
        {
          id: SUPPLIER_USER_ID,
          name: "Test Pemasok",
          email: `sup-${RUN_TAG}@example.test`,
          role: "pemasok",
        },
        {
          id: OTHER_SUPPLIER_ID,
          name: "Other Pemasok",
          email: `sup2-${RUN_TAG}@example.test`,
          role: "pemasok",
        },
        {
          id: REQUESTER_USER_ID,
          name: "Test Peminta",
          email: `req-${RUN_TAG}@example.test`,
          role: "peminta",
        },
        {
          id: ADMIN_USER_ID,
          name: "Test Admin",
          email: `adm-${RUN_TAG}@example.test`,
          role: "admin",
        },
      ],
    });

    await prisma.verificationFile.createMany({
      data: [
        {
          id: SUPPLIER_FILE_ID,
          ownerUserId: SUPPLIER_USER_ID,
          storageKey: `verification/test-${SUPPLIER_FILE_ID}.jpg`,
          mimeType: "image/jpeg",
          sizeBytes: 120_000,
          sha256Hash: DUMMY_SHA256,
        },
        {
          id: OTHER_FILE_ID,
          ownerUserId: OTHER_SUPPLIER_ID,
          storageKey: `verification/test-${OTHER_FILE_ID}.jpg`,
          mimeType: "image/jpeg",
          sizeBytes: 120_000,
          sha256Hash: DUMMY_SHA256,
        },
      ],
    });
  });

  afterAll(async () => {
    const prisma = getTestPrisma();

    await prisma.supplierProfile.updateMany({
      where: { userId: { in: [SUPPLIER_USER_ID, OTHER_SUPPLIER_ID] } },
      data: { activeSubmissionId: null },
    });

    await prisma.user.deleteMany({
      where: {
        id: {
          in: [
            SUPPLIER_USER_ID,
            OTHER_SUPPLIER_ID,
            REQUESTER_USER_ID,
            ADMIN_USER_ID,
          ],
        },
      },
    });

    await prisma.district.deleteMany({ where: { id: DISTRICT_ID } });
    await prisma.regency.deleteMany({ where: { id: REGENCY_ID } });

    await disconnectTestPrisma();
  });

  it(
    "saves and retrieves requester profile with server-computed completeness (US-103)",
    async () => {
      const actor: ProfileActor = {
        userId: REQUESTER_USER_ID,
        role: "peminta",
      };

      const before = await profileService.getProfileForUser(actor);

      expect(before.role).toBe("peminta");

      if (before.role === "peminta") {
        expect(before.isProfileComplete).toBe(false);
        expect(before.profile).toBeNull();
      }

      await expect(
        profileService.saveRequesterProfile(actor, {
          name: "UMKM Test Bandung",
          requesterType: "umkm",
          regencyId: REGENCY_ID,
          districtId: "non-existent",
          whatsapp: "0812-3456-7890",
        })
      ).rejects.toMatchObject({ code: "VALIDATION_ERROR", httpStatus: 400 });

      const saved = await profileService.saveRequesterProfile(actor, {
        name: "UMKM Test Bandung",
        requesterType: "umkm",
        regencyId: REGENCY_ID,
        districtId: DISTRICT_ID,
        whatsapp: "0812-3456-7890",
      });

      expect(saved.isProfileComplete).toBe(true);
      expect(saved.profile.whatsappNumber).toBe("6281234567890");
      expect(saved.profile.regencyName).toBe(`Test Regency ${RUN_TAG}`);

      const after = await profileService.getProfileForUser(actor);

      if (after.role === "peminta") {
        expect(after.isProfileComplete).toBe(true);
        expect(after.profile?.name).toBe("UMKM Test Bandung");
      }
    },
    INTEGRATION_TEST_TIMEOUT_MS
  );

  it(
    "runs full supplier submission, admin reject, resubmit, and concurrent approve lock (US-103, US-104)",
    async () => {
      const supplier: ProfileActor = {
        userId: SUPPLIER_USER_ID,
        role: "pemasok",
      };

      const admin: VerificationActor = {
        userId: ADMIN_USER_ID,
        role: "admin",
      };

    await expect(
      profileService.getProfileForUser(admin)
    ).rejects.toMatchObject({ code: "FORBIDDEN", httpStatus: 403 });

    await expect(
      profileService.submitSupplierProfile(supplier, {
        name: "CV Konveksi Uji",
        businessType: "pabrik",
        regencyId: REGENCY_ID,
        districtId: DISTRICT_ID,
        whatsapp: "+62 812 3456 7890",
        verificationFileIds: [OTHER_FILE_ID],
      })
    ).rejects.toMatchObject({ code: "NOT_FOUND", httpStatus: 404 });

    const firstSub = await profileService.submitSupplierProfile(supplier, {
      name: "CV Konveksi Uji",
      businessType: "pabrik",
      regencyId: REGENCY_ID,
      districtId: DISTRICT_ID,
      whatsapp: "+62 812 3456 7890",
      verificationFileIds: [SUPPLIER_FILE_ID],
    });

    expect(firstSub.status).toBe("pending");

    await expect(
      profileService.submitSupplierProfile(supplier, {
        name: "CV Konveksi Uji 2",
        businessType: "pabrik",
        regencyId: REGENCY_ID,
        districtId: DISTRICT_ID,
        whatsapp: "081234567890",
        verificationFileIds: [SUPPLIER_FILE_ID],
      })
    ).rejects.toMatchObject({
      code: "PENDING_SUBMISSION_EXISTS",
      httpStatus: 409,
    });

    await expect(
      verificationService.listPendingSupplierVerifications(supplier)
    ).rejects.toMatchObject({ code: "FORBIDDEN", httpStatus: 403 });

    const queue = await verificationService.listPendingSupplierVerifications(
      admin
    );

    expect(
      queue.some((item) => item.submissionId === firstSub.submissionId)
    ).toBe(true);

    const detail = await verificationService.getSupplierVerificationDetail(
      admin,
      firstSub.submissionId
    );

    expect(detail.files.at(0)?.downloadPath).toBe(
      `/api/v1/files/verification/${SUPPLIER_FILE_ID}`
    );

    const rejectionReason =
      "Foto tempat usaha buram dan papan nama tidak terlihat jelas.";

    const rejected = await verificationService.decideSupplierVerification(
      admin,
      {
        submissionId: firstSub.submissionId,
        decision: "reject",
        reason: rejectionReason,
      }
    );

    expect(rejected.status).toBe("rejected");

    const afterReject = await profileService.getProfileForUser(supplier);

    if (afterReject.role === "pemasok") {
      expect(afterReject.verificationStatus).toBe("rejected");
      expect(afterReject.latestSubmission?.rejectionReason).toBe(
        rejectionReason
      );
    }

    const secondSub = await profileService.submitSupplierProfile(supplier, {
      name: "CV Konveksi Uji Revisi",
      businessType: "pabrik",
      regencyId: REGENCY_ID,
      districtId: DISTRICT_ID,
      whatsapp: "081234567899",
      verificationFileIds: [SUPPLIER_FILE_ID],
    });

    const settled = await Promise.allSettled([
      verificationService.decideSupplierVerification(admin, {
        submissionId: secondSub.submissionId,
        decision: "approve",
      }),
      verificationService.decideSupplierVerification(admin, {
        submissionId: secondSub.submissionId,
        decision: "approve",
      }),
    ]);

    const fulfilledCount = settled.filter(
      (item) => item.status === "fulfilled"
    ).length;

    const rejectedItems = settled.filter((item) => item.status === "rejected");

    expect(fulfilledCount).toBe(1);
    expect(rejectedItems).toHaveLength(1);

    const conflictReason = rejectedItems.at(0)?.reason;

    expect(conflictReason).toBeInstanceOf(DomainError);

    if (conflictReason instanceof DomainError) {
      expect(conflictReason.code).toBe("ALREADY_DECIDED");
    }

    const finalProfile = await profileService.getProfileForUser(supplier);

    if (finalProfile.role === "pemasok") {
      expect(finalProfile.verificationStatus).toBe("verified");
      expect(finalProfile.activeProfile?.id).toBe(secondSub.submissionId);
      expect(finalProfile.activeProfile?.businessName).toBe(
        "CV Konveksi Uji Revisi"
      );
    }
  },
    INTEGRATION_TEST_TIMEOUT_MS
  );
});
