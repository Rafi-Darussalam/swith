import { describe, expect, it } from "vitest";

import { DomainError } from "@/lib/errors";

import { createProfileService } from "./profile-service";
import type { ProfileServiceDependencies } from "./profile-service";

const createStubDeps = (overrides: Partial<ProfileServiceDependencies> = {}) =>
  ({
    isValidRegion: async () => await Promise.resolve(true),
    countOwnedFiles: async (_ownerUserId, fileIds) =>
      await Promise.resolve(fileIds.length),
    findSupplierProfile: async () => await Promise.resolve(null),
    findRequesterProfile: async () => await Promise.resolve(null),
    createInitialSupplierSubmission: async () =>
      await Promise.resolve({
        submissionId: "sub-1",
        status: "pending",
        verificationStatus: "pending",
        submittedAt: "2026-12-13T04:00:00.000Z",
      }),
    upsertRequesterProfile: async (params) =>
      await Promise.resolve({
        id: "req-1",
        name: params.name,
        requesterType: params.requesterType,
        regencyId: params.regencyId,
        regencyName: "Kota Bandung",
        districtId: params.districtId,
        districtName: "Cicendo",
        whatsappNumber: params.whatsappNumber,
        updatedAt: "2026-12-13T04:00:00.000Z",
      }),
    logSecurityEvent: () => {},
    ...overrides,
  }) satisfies ProfileServiceDependencies;

describe("profileService (US-103)", () => {
  it("forbids admin from accessing business profile (SR-030)", async () => {
    const service = createProfileService(createStubDeps());

    await expect(
      service.getProfileForUser({ userId: "admin-1", role: "admin" }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      httpStatus: 403,
    });
  });

  it("returns unsubmitted supplier profile when no profile record exists yet", async () => {
    const service = createProfileService(createStubDeps());

    const view = await service.getProfileForUser({
      userId: "sup-1",
      role: "pemasok",
    });

    expect(view).toEqual({
      role: "pemasok",
      verificationStatus: "unsubmitted",
      hasPendingSubmission: false,
      activeProfile: null,
      latestSubmission: null,
    });
  });

  it("saves requester profile with normalized WhatsApp and computes completeness", async () => {
    let savedWhatsapp = "";

    const service = createProfileService(
      createStubDeps({
        upsertRequesterProfile: async (params) => {
          savedWhatsapp = params.whatsappNumber;

          return await Promise.resolve({
            id: "req-1",
            name: params.name,
            requesterType: params.requesterType,
            regencyId: params.regencyId,
            regencyName: "Kota Bandung",
            districtId: params.districtId,
            districtName: "Cicendo",
            whatsappNumber: params.whatsappNumber,
            updatedAt: "2026-12-13T04:00:00.000Z",
          });
        },
      }),
    );

    const result = await service.saveRequesterProfile(
      { userId: "req-user-1", role: "peminta" },
      {
        name: "UMKM Perca Jaya",
        requesterType: "umkm",
        regencyId: "3273",
        districtId: "327301",
        whatsapp: "0812-3456-7890",
      },
    );

    expect(savedWhatsapp).toBe("6281234567890");
    expect(result.isProfileComplete).toBe(true);
    expect(result.profile.regencyName).toBe("Kota Bandung");
    expect(result.profile.whatsappNumber).toBe("6281234567890");
  });

  it("rejects profile submission when regency and district do not match (SR-028)", async () => {
    const service = createProfileService(
      createStubDeps({
        isValidRegion: async () => await Promise.resolve(false),
      }),
    );

    await expect(
      service.saveRequesterProfile(
        { userId: "req-user-1", role: "peminta" },
        {
          name: "UMKM Perca Jaya",
          requesterType: "umkm",
          regencyId: "3273",
          districtId: "999999",
          whatsapp: "081234567890",
        },
      ),
    ).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
      httpStatus: 400,
    });
  });

  it("rejects supplier submission when a verification file is not owned by caller (SR-037)", async () => {
    const service = createProfileService(
      createStubDeps({
        countOwnedFiles: async () => await Promise.resolve(0),
      }),
    );

    await expect(
      service.submitSupplierProfile(
        { userId: "sup-1", role: "pemasok" },
        {
          name: "CV Konveksi Bandung",
          businessType: "pabrik",
          regencyId: "3273",
          districtId: "327301",
          whatsapp: "+62 812 3456 7890",
          verificationFileIds: ["other-users-file"],
        },
      ),
    ).rejects.toMatchObject({
      code: "NOT_FOUND",
      httpStatus: 404,
    });
  });

  it("submits supplier profile with deduplicated files and normalized WhatsApp", async () => {
    let submittedFiles: string[] = [];
    let submittedWhatsapp = "";

    const service = createProfileService(
      createStubDeps({
        createInitialSupplierSubmission: async (params) => {
          submittedFiles = params.fileIds;
          submittedWhatsapp = params.whatsappNumber;

          return await Promise.resolve({
            submissionId: "sub-new-1",
            status: "pending",
            verificationStatus: "pending",
            submittedAt: "2026-12-13T04:10:00.000Z",
          });
        },
      }),
    );

    const result = await service.submitSupplierProfile(
      { userId: "sup-1", role: "pemasok" },
      {
        name: "CV Konveksi Bandung",
        businessType: "pabrik",
        regencyId: "3273",
        districtId: "327301",
        whatsapp: "+62 812-3456-7890",
        verificationFileIds: ["file-1", "file-1", "file-2"],
      },
    );

    expect(submittedFiles).toEqual(["file-1", "file-2"]);
    expect(submittedWhatsapp).toBe("6281234567890");
    expect(result).toEqual({
      submissionId: "sub-new-1",
      status: "pending",
      verificationStatus: "pending",
      submittedAt: "2026-12-13T04:10:00.000Z",
    });
  });

  it("propagates PENDING_SUBMISSION_EXISTS conflict when supplier already has pending submission", async () => {
    const service = createProfileService(
      createStubDeps({
        createInitialSupplierSubmission: async () =>
          await Promise.reject(
            new DomainError({
              code: "PENDING_SUBMISSION_EXISTS",
              httpStatus: 409,
              safeMessage:
                "Pengajuan profil sedang menunggu verifikasi dan tidak dapat diubah.",
            }),
          ),
      }),
    );

    await expect(
      service.submitSupplierProfile(
        { userId: "sup-1", role: "pemasok" },
        {
          name: "CV Konveksi Bandung",
          businessType: "pabrik",
          regencyId: "3273",
          districtId: "327301",
          whatsapp: "081234567890",
          verificationFileIds: ["file-1"],
        },
      ),
    ).rejects.toMatchObject({
      code: "PENDING_SUBMISSION_EXISTS",
      httpStatus: 409,
    });
  });
});
