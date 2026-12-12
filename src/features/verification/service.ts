import { z } from "zod";

import type {
  BusinessType,
  SubmissionStatus,
  SubmissionType,
} from "@/generated/prisma/enums";
import type { DecideVerificationInput } from "@/features/verification/schemas";
import { DomainError } from "@/lib/errors";
import { logInfo, logWarn } from "@/lib/logger";
import { prisma } from "@/lib/prisma";

const uuidSchema = z.uuid();

interface LockedSubmissionRow {
  id: string;
  supplier_profile_id: string;
  status: SubmissionStatus;
}

export interface PendingVerificationItem {
  id: string;
  submissionType: SubmissionType;
  businessName: string;
  businessType: BusinessType;
  regencyName: string;
  createdAt: Date;
}

export interface VerificationDetailView {
  id: string;
  submissionType: SubmissionType;
  status: SubmissionStatus;
  businessName: string;
  businessType: BusinessType;
  regencyName: string;
  districtName: string;
  whatsappNumber: string;
  payoutChannel: string;
  payoutAccountNumber: string;
  payoutAccountHolder: string;
  rejectionReason: string | null;
  reviewedAt: Date | null;
  createdAt: Date;
  supplierEmail: string;
  files: {
    fileId: string;
    mimeType: string;
    sizeBytes: number;
    sortOrder: number;
  }[];
  decisionHistory: {
    id: string;
    submissionType: SubmissionType;
    status: SubmissionStatus;
    rejectionReason: string | null;
    reviewedAt: Date | null;
    reviewedByAdminName: string | null;
    createdAt: Date;
  }[];
}

export interface VerificationDecisionOutput {
  submissionId: string;
  status: "approved" | "rejected";
  reviewedAt: string;
}

// US-104: pending queue ordered oldest first.
export const listPendingVerifications = async (): Promise<
  PendingVerificationItem[]
> => {
  const rows = await prisma.supplierProfileSubmission.findMany({
    where: { status: "pending" },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      submissionType: true,
      businessName: true,
      businessType: true,
      createdAt: true,
      regency: { select: { name: true } },
    },
  });

  return rows.map((row) => ({
    id: row.id,
    submissionType: row.submissionType,
    businessName: row.businessName,
    businessType: row.businessType,
    regencyName: row.regency.name,
    createdAt: row.createdAt,
  }));
};

export const getVerificationDetail = async (
  submissionId: string
): Promise<VerificationDetailView> => {
  if (!uuidSchema.safeParse(submissionId).success) {
    throw new DomainError({
      code: "NOT_FOUND",
      httpStatus: 404,
      safeMessage: "Pengajuan verifikasi tidak ditemukan.",
    });
  }

  const submission = await prisma.supplierProfileSubmission.findUnique({
    where: { id: submissionId },
    select: {
      id: true,
      supplierProfileId: true,
      submissionType: true,
      status: true,
      businessName: true,
      businessType: true,
      whatsappNumber: true,
      payoutChannel: true,
      payoutAccountNumber: true,
      payoutAccountHolder: true,
      rejectionReason: true,
      reviewedAt: true,
      createdAt: true,
      regency: { select: { name: true } },
      district: { select: { name: true } },
      supplierProfile: {
        select: {
          user: { select: { email: true } },
        },
      },
      files: {
        orderBy: { sortOrder: "asc" },
        select: {
          fileId: true,
          sortOrder: true,
          file: { select: { mimeType: true, sizeBytes: true } },
        },
      },
    },
  });

  if (!submission) {
    throw new DomainError({
      code: "NOT_FOUND",
      httpStatus: 404,
      safeMessage: "Pengajuan verifikasi tidak ditemukan.",
    });
  }

  // SR-036: immutable decision history for admin review.
  const historyRows = await prisma.supplierProfileSubmission.findMany({
    where: {
      supplierProfileId: submission.supplierProfileId,
      status: { in: ["approved", "rejected"] },
    },
    orderBy: { reviewedAt: "desc" },
    select: {
      id: true,
      submissionType: true,
      status: true,
      rejectionReason: true,
      reviewedAt: true,
      createdAt: true,
      reviewedByAdmin: { select: { name: true } },
    },
  });

  return {
    id: submission.id,
    submissionType: submission.submissionType,
    status: submission.status,
    businessName: submission.businessName,
    businessType: submission.businessType,
    regencyName: submission.regency.name,
    districtName: submission.district.name,
    whatsappNumber: submission.whatsappNumber,
    payoutChannel: submission.payoutChannel,
    payoutAccountNumber: submission.payoutAccountNumber,
    payoutAccountHolder: submission.payoutAccountHolder,
    rejectionReason: submission.rejectionReason,
    reviewedAt: submission.reviewedAt,
    createdAt: submission.createdAt,
    supplierEmail: submission.supplierProfile.user.email,
    files: submission.files.map((item) => ({
      fileId: item.fileId,
      mimeType: item.file.mimeType,
      sizeBytes: item.file.sizeBytes,
      sortOrder: item.sortOrder,
    })),
    decisionHistory: historyRows.map((entry) => ({
      id: entry.id,
      submissionType: entry.submissionType,
      status: entry.status,
      rejectionReason: entry.rejectionReason,
      reviewedAt: entry.reviewedAt,
      reviewedByAdminName: entry.reviewedByAdmin?.name ?? null,
      createdAt: entry.createdAt,
    })),
  };
};

// US-104 / SR-033 / SR-039: atomic single-decision lock on pending submission.
export const decideSupplierVerification = async (
  adminUserId: string,
  input: DecideVerificationInput
): Promise<VerificationDecisionOutput> => {
  const result = await prisma.$transaction(async (tx) => {
    const lockedRows = await tx.$queryRaw<LockedSubmissionRow[]>`
      SELECT "id", "supplier_profile_id", "status"
      FROM "supplier_profile_submissions"
      WHERE "id" = ${input.submissionId}::uuid
      FOR UPDATE
    `;

    const locked = lockedRows[0];
    if (!locked) {
      throw new DomainError({
        code: "NOT_FOUND",
        httpStatus: 404,
        safeMessage: "Pengajuan verifikasi tidak ditemukan.",
      });
    }

    if (locked.status !== "pending") {
      logWarn("security.verification_already_decided", {
        adminUserId,
        submissionId: locked.id,
        currentStatus: locked.status,
      });
      throw new DomainError({
        code: "ALREADY_DECIDED",
        httpStatus: 409,
        safeMessage: "Pengajuan verifikasi ini sudah diputuskan.",
      });
    }

    const profile = await tx.supplierProfile.findUnique({
      where: { id: locked.supplier_profile_id },
      select: { id: true, activeSubmissionId: true },
    });

    if (!profile) {
      throw new DomainError({
        code: "NOT_FOUND",
        httpStatus: 404,
        safeMessage: "Profil pemasok tidak ditemukan.",
      });
    }

    const now = new Date();
    const nextStatus = input.decision === "approve" ? "approved" : "rejected";
    const rejectionReason =
      input.decision === "reject" ? (input.reason ?? null) : null;

    await tx.supplierProfileSubmission.update({
      where: { id: locked.id },
      data: {
        status: nextStatus,
        reviewedByAdminId: adminUserId,
        reviewedAt: now,
        rejectionReason,
      },
    });

    if (input.decision === "approve") {
      await tx.supplierProfile.update({
        where: { id: profile.id },
        data: {
          verificationStatus: "verified",
          activeSubmissionId: locked.id,
        },
      });
    } else if (profile.activeSubmissionId === null) {
      // Preserve verified status if an active submission already exists (SR-040).
      await tx.supplierProfile.update({
        where: { id: profile.id },
        data: {
          verificationStatus: "rejected",
        },
      });
    }

    return {
      submissionId: locked.id,
      status: nextStatus,
      reviewedAt: now.toISOString(),
    } satisfies VerificationDecisionOutput;
  });

  logInfo("verification.decided", {
    adminUserId,
    submissionId: result.submissionId,
    status: result.status,
  });

  return result;
};
