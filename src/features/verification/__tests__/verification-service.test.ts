import { beforeEach, describe, expect, it, vi } from "vitest";

const mockPrisma = vi.hoisted(() => ({
  $transaction: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: mockPrisma,
}));

import { decideVerificationSchema } from "@/features/verification/schemas";
import { decideSupplierVerification } from "@/features/verification/service";

const SUBMISSION_ID = "0193d801-1122-7a00-8899-aabbccddeeff";

describe("US-104 admin verification schema & atomic decisions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("requires 10..500 character reason for rejection", () => {
    expect(
      decideVerificationSchema.safeParse({
        submissionId: SUBMISSION_ID,
        decision: "reject",
        reason: "terlalu",
      }).success
    ).toBe(false);

    expect(
      decideVerificationSchema.safeParse({
        submissionId: SUBMISSION_ID,
        decision: "reject",
        reason: "Foto tempat usaha buram dan tidak terlihat jelas.",
      }).success
    ).toBe(true);

    expect(
      decideVerificationSchema.safeParse({
        submissionId: SUBMISSION_ID,
        decision: "approve",
      }).success
    ).toBe(true);
  });

  it("rejects second decision on an already decided submission (SR-033 / SR-039)", async () => {
    mockPrisma.$transaction.mockImplementation(
      async (callback: (tx: unknown) => Promise<unknown>) =>
        await callback({
          $queryRaw: vi.fn().mockResolvedValue([
            {
              id: SUBMISSION_ID,
              supplier_profile_id: "prof-1",
              status: "approved",
            },
          ]),
        })
    );

    await expect(
      decideSupplierVerification("admin-1", {
        submissionId: SUBMISSION_ID,
        decision: "reject",
        reason: "Alasan penolakan yang cukup panjang untuk validasi.",
      })
    ).rejects.toMatchObject({
      code: "ALREADY_DECIDED",
      httpStatus: 409,
    });
  });

  it("approves pending submission and sets supplier verified + activeSubmissionId", async () => {
    const updateSubmission = vi.fn().mockResolvedValue({});
    const updateProfile = vi.fn().mockResolvedValue({});

    mockPrisma.$transaction.mockImplementation(
      async (callback: (tx: unknown) => Promise<unknown>) =>
        await callback({
          $queryRaw: vi.fn().mockResolvedValue([
            {
              id: SUBMISSION_ID,
              supplier_profile_id: "prof-1",
              status: "pending",
            },
          ]),
          supplierProfile: {
            findUnique: vi.fn().mockResolvedValue({
              id: "prof-1",
              activeSubmissionId: null,
            }),
            update: updateProfile,
          },
          supplierProfileSubmission: {
            update: updateSubmission,
          },
        })
    );

    const result = await decideSupplierVerification("admin-1", {
      submissionId: SUBMISSION_ID,
      decision: "approve",
    });

    expect(result.status).toBe("approved");
    expect(result.submissionId).toBe(SUBMISSION_ID);
    expect(updateProfile).toHaveBeenCalledWith({
      where: { id: "prof-1" },
      data: {
        verificationStatus: "verified",
        activeSubmissionId: SUBMISSION_ID,
      },
    });
  });
});
