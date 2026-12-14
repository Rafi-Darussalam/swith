import { describe, expect, it } from "vitest";

import { DomainError } from "@/lib/errors";

import {
  buildRevisionDiff,
  createVerificationService,
} from "./verification-service";
import type { VerificationServiceDependencies } from "./verification-service";

const SUBMISSION_ID = "0193d801-1122-7a00-8899-aabbccddeeff";

const createStubDeps = (
  overrides: Partial<VerificationServiceDependencies> = {},
) =>
  ({
    listPendingSubmissions: async () =>
      await Promise.resolve([
        {
          submissionId: "sub-oldest",
          supplierProfileId: "prof-1",
          businessName: "CV Lama Jaya",
          businessType: "pabrik",
          regencyName: "Kota Bandung",
          districtName: "Cicendo",
          submissionType: "initial",
          submittedAt: "2026-12-12T08:00:00.000Z",
        },
        {
          submissionId: "sub-newer",
          supplierProfileId: "prof-2",
          businessName: "Toko Baru",
          businessType: "toko",
          regencyName: "Kota Bandung",
          districtName: "Coblong",
          submissionType: "revision",
          submittedAt: "2026-12-13T08:00:00.000Z",
        },
      ]),
    findSubmissionDetail: async () =>
      await Promise.resolve({
        submissionId: SUBMISSION_ID,
        supplierProfileId: "prof-1",
        submissionType: "revision",
        status: "pending",
        businessName: "CV Konveksi Baru",
        businessType: "pabrik",
        regencyName: "Kota Bandung",
        districtName: "Coblong",
        whatsappNumber: "6281234567899",
        submittedAt: "2026-12-13T03:00:00.000Z",
        reviewedAt: null,
        rejectionReason: null,
        files: [
          {
            fileId: "file-1",
            mimeType: "image/jpeg",
            sizeBytes: 250_000,
            sortOrder: 1,
            downloadPath: "/api/v1/files/verification/file-1",
          },
        ],
        history: [
          {
            submissionId: "sub-prev",
            submissionType: "initial",
            status: "approved",
            rejectionReason: null,
            reviewedAt: "2026-12-10T03:00:00.000Z",
            reviewedByAdminName: "Admin Swith",
          },
        ],
        revisionDiff: buildRevisionDiff(
          {
            businessName: "CV Konveksi Lama",
            businessType: "pabrik",
            regencyName: "Kota Bandung",
            districtName: "Cicendo",
            whatsappNumber: "6281234567890",
          },
          {
            businessName: "CV Konveksi Baru",
            businessType: "pabrik",
            regencyName: "Kota Bandung",
            districtName: "Coblong",
            whatsappNumber: "6281234567899",
          },
        ),
      }),
    applyDecision: async ({ submissionId, decision, reviewedAt }) =>
      await Promise.resolve({
        result: {
          submissionId,
          status: decision === "approve" ? "approved" : "rejected",
          reviewedAt: reviewedAt.toISOString(),
        },
        supplierProfileId: "prof-1",
        submissionType: "initial",
      }),
    logSecurityEvent: () => {},
    ...overrides,
  }) satisfies VerificationServiceDependencies;

describe("verificationService (US-104)", () => {
  it("enforces admin authorization across queue, detail, and decision (SR-032)", async () => {
    const service = createVerificationService(createStubDeps());

    await expect(
      service.listPendingSupplierVerifications({
        userId: "sup-1",
        role: "pemasok",
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN", httpStatus: 403 });

    await expect(
      service.getSupplierVerificationDetail(
        { userId: "req-1", role: "peminta" },
        SUBMISSION_ID,
      ),
    ).rejects.toMatchObject({ code: "FORBIDDEN", httpStatus: 403 });

    await expect(
      service.decideSupplierVerification(
        { userId: "sup-1", role: "pemasok" },
        { submissionId: SUBMISSION_ID, decision: "approve" },
      ),
    ).rejects.toMatchObject({ code: "FORBIDDEN", httpStatus: 403 });
  });

  it("lists pending supplier verifications ordered oldest first", async () => {
    const service = createVerificationService(createStubDeps());

    const queue = await service.listPendingSupplierVerifications({
      userId: "admin-1",
      role: "admin",
    });

    expect(queue).toHaveLength(2);
    expect(queue.at(0)?.submissionId).toBe("sub-oldest");
    expect(queue.at(0)?.submissionType).toBe("initial");
    expect(queue.at(1)?.submissionId).toBe("sub-newer");
    expect(queue.at(1)?.submissionType).toBe("revision");
  });

  it("returns detail with download links, decision history, and revision diff", async () => {
    const service = createVerificationService(createStubDeps());

    const detail = await service.getSupplierVerificationDetail(
      { userId: "admin-1", role: "admin" },
      SUBMISSION_ID,
    );

    expect(detail.files.at(0)?.downloadPath).toBe(
      "/api/v1/files/verification/file-1",
    );
    expect(detail.history).toHaveLength(1);
    expect(detail.revisionDiff).toEqual([
      {
        field: "businessName",
        previousValue: "CV Konveksi Lama",
        nextValue: "CV Konveksi Baru",
      },
      {
        field: "districtName",
        previousValue: "Cicendo",
        nextValue: "Coblong",
      },
      {
        field: "whatsappNumber",
        previousValue: "6281234567890",
        nextValue: "6281234567899",
      },
    ]);
  });

  it("approves and rejects pending submissions and records timestamp", async () => {
    const fixedDate = new Date("2026-12-13T04:20:00.000Z");

    const service = createVerificationService(
      createStubDeps({ now: () => fixedDate }),
    );

    const approved = await service.decideSupplierVerification(
      { userId: "admin-1", role: "admin" },
      { submissionId: SUBMISSION_ID, decision: "approve" },
    );

    const rejected = await service.decideSupplierVerification(
      { userId: "admin-1", role: "admin" },
      {
        submissionId: SUBMISSION_ID,
        decision: "reject",
        reason: "Foto tempat usaha buram dan papan nama tidak terlihat.",
      },
    );

    expect(approved).toEqual({
      submissionId: SUBMISSION_ID,
      status: "approved",
      reviewedAt: "2026-12-13T04:20:00.000Z",
    });
    expect(rejected).toEqual({
      submissionId: SUBMISSION_ID,
      status: "rejected",
      reviewedAt: "2026-12-13T04:20:00.000Z",
    });
  });

  it("rejects second decision with ALREADY_DECIDED (SR-033, SR-039)", async () => {
    const service = createVerificationService(
      createStubDeps({
        applyDecision: async () =>
          await Promise.reject(
            new DomainError({
              code: "ALREADY_DECIDED",
              httpStatus: 409,
              safeMessage: "Pengajuan verifikasi ini sudah diputuskan.",
            }),
          ),
      }),
    );

    await expect(
      service.decideSupplierVerification(
        { userId: "admin-2", role: "admin" },
        { submissionId: SUBMISSION_ID, decision: "approve" },
      ),
    ).rejects.toMatchObject({
      code: "ALREADY_DECIDED",
      httpStatus: 409,
    });
  });
});
