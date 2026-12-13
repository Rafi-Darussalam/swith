import { randomUUID } from "node:crypto";

import { DomainError } from "@/lib/errors";
import { logSecurityEvent } from "@/lib/logger";
import type { SecurityLogEntry } from "@/lib/logger";
import type { AppUserRole } from "@/shared/schemas/auth.schema";
import type {
  DecideSupplierVerificationInput,
  SupplierBusinessType,
} from "@/shared/schemas/profile";

const HTTP_FORBIDDEN = 403;
const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;

export interface VerificationActor {
  userId: string;
  role: AppUserRole;
}

export interface PendingVerificationItem {
  submissionId: string;
  supplierProfileId: string;
  businessName: string;
  businessType: SupplierBusinessType;
  regencyName: string;
  districtName: string;
  submissionType: "initial" | "revision";
  submittedAt: string;
}

export interface VerificationFileLink {
  fileId: string;
  mimeType: string;
  sizeBytes: number;
  sortOrder: number;
  downloadPath: string;
}

export interface VerificationHistoryEntry {
  submissionId: string;
  submissionType: "initial" | "revision";
  status: "approved" | "rejected";
  rejectionReason: string | null;
  reviewedAt: string;
  reviewedByAdminName: string | null;
}

export interface RevisionFieldComparison {
  field: string;
  previousValue: string;
  nextValue: string;
}

export interface SupplierVerificationDetail {
  submissionId: string;
  supplierProfileId: string;
  submissionType: "initial" | "revision";
  status: "pending" | "approved" | "rejected";
  businessName: string;
  businessType: SupplierBusinessType;
  regencyName: string;
  districtName: string;
  whatsappNumber: string;
  submittedAt: string;
  reviewedAt: string | null;
  rejectionReason: string | null;
  files: VerificationFileLink[];
  history: VerificationHistoryEntry[];
  revisionDiff: RevisionFieldComparison[];
}

export interface VerificationDecisionOutput {
  submissionId: string;
  status: "approved" | "rejected";
  reviewedAt: string;
}

export interface AppliedDecisionRecord {
  result: VerificationDecisionOutput;
  supplierProfileId: string;
  submissionType: "initial" | "revision";
}

export interface VerificationServiceDependencies {
  listPendingSubmissions: () => Promise<PendingVerificationItem[]>;
  findSubmissionDetail: (
    submissionId: string
  ) => Promise<SupplierVerificationDetail | null>;
  applyDecision: (params: {
    submissionId: string;
    adminUserId: string;
    decision: "approve" | "reject";
    reason: string | null;
    reviewedAt: Date;
  }) => Promise<AppliedDecisionRecord>;
  logSecurityEvent: (entry: SecurityLogEntry) => void;
  now?: () => Date;
}

export interface ComparableProfileFields {
  businessName: string;
  businessType: SupplierBusinessType;
  regencyName: string;
  districtName: string;
  whatsappNumber: string;
}

const COMPARABLE_FIELDS: (keyof ComparableProfileFields)[] = [
  "businessName",
  "businessType",
  "regencyName",
  "districtName",
  "whatsappNumber",
];

export const buildRevisionDiff = (
  previous: ComparableProfileFields,
  next: ComparableProfileFields
): RevisionFieldComparison[] => {
  const diff: RevisionFieldComparison[] = [];

  for (const field of COMPARABLE_FIELDS) {
    if (previous[field] !== next[field]) {
      diff.push({
        field,
        previousValue: previous[field],
        nextValue: next[field],
      });
    }
  }

  return diff;
};

export const createVerificationService = (
  deps: VerificationServiceDependencies
) => {
  const now = deps.now ?? (() => new Date());

  const assertAdmin = (
    actor: VerificationActor,
    event: string,
    requestId: string
  ) => {
    if (actor.role === "admin") {
      return;
    }

    deps.logSecurityEvent({
      component: "verification",
      actorId: actor.userId,
      event,
      outcome: "denied",
      requestId,
      details: { role: actor.role },
    });

    throw new DomainError({
      code: "FORBIDDEN",
      httpStatus: HTTP_FORBIDDEN,
      safeMessage: "Akses verifikasi hanya diperuntukkan bagi Admin.",
    });
  };

  const listPendingSupplierVerifications = async (
    actor: VerificationActor,
    requestId: string = randomUUID()
  ): Promise<PendingVerificationItem[]> => {
    assertAdmin(actor, "verification.queue.forbidden", requestId);

    return await deps.listPendingSubmissions();
  };

  const getSupplierVerificationDetail = async (
    actor: VerificationActor,
    submissionId: string,
    requestId: string = randomUUID()
  ): Promise<SupplierVerificationDetail> => {
    assertAdmin(actor, "verification.detail.forbidden", requestId);

    const detail = await deps.findSubmissionDetail(submissionId);

    if (detail === null) {
      throw new DomainError({
        code: "NOT_FOUND",
        httpStatus: HTTP_NOT_FOUND,
        safeMessage: "Pengajuan verifikasi tidak ditemukan.",
      });
    }

    return detail;
  };

  const decideSupplierVerification = async (
    actor: VerificationActor,
    input: DecideSupplierVerificationInput,
    requestId: string = randomUUID()
  ): Promise<VerificationDecisionOutput> => {
    assertAdmin(actor, "verification.decide.forbidden", requestId);

    const applied = await deps.applyDecision({
      submissionId: input.submissionId,
      adminUserId: actor.userId,
      decision: input.decision,
      reason: input.decision === "reject" ? (input.reason ?? "") : null,
      reviewedAt: now(),
    });

    deps.logSecurityEvent({
      component: "verification",
      actorId: actor.userId,
      event: `verification.decide.${applied.result.status}`,
      outcome: "success",
      requestId,
      details: {
        submissionId: applied.result.submissionId,
        supplierProfileId: applied.supplierProfileId,
        submissionType: applied.submissionType,
      },
    });

    return applied.result;
  };

  return {
    listPendingSupplierVerifications,
    getSupplierVerificationDetail,
    decideSupplierVerification,
  };
};

interface LockedSubmissionRow {
  id: string;
  supplier_profile_id: string;
  submission_type: "initial" | "revision";
  status: "pending" | "approved" | "rejected";
}

const loadPrisma = async () => {
  const { prisma } = await import("@/lib/prisma");

  return prisma;
};

export const verificationService = createVerificationService({
  listPendingSubmissions: async () => {
    const prisma = await loadPrisma();

    const rows = await prisma.supplierProfileSubmission.findMany({
      where: { status: "pending" },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        supplierProfileId: true,
        businessName: true,
        businessType: true,
        submissionType: true,
        createdAt: true,
        regency: { select: { name: true } },
        district: { select: { name: true } },
      },
    });

    return rows.map((row) => ({
      submissionId: row.id,
      supplierProfileId: row.supplierProfileId,
      businessName: row.businessName,
      businessType: row.businessType,
      regencyName: row.regency.name,
      districtName: row.district.name,
      submissionType: row.submissionType,
      submittedAt: row.createdAt.toISOString(),
    }));
  },

  findSubmissionDetail: async (submissionId) => {
    const prisma = await loadPrisma();

    const row = await prisma.supplierProfileSubmission.findUnique({
      where: { id: submissionId },
      include: {
        regency: { select: { name: true } },
        district: { select: { name: true } },
        files: {
          orderBy: { sortOrder: "asc" },
          select: {
            fileId: true,
            sortOrder: true,
            file: { select: { mimeType: true, sizeBytes: true } },
          },
        },
        supplierProfile: {
          select: {
            activeSubmission: {
              select: {
                businessName: true,
                businessType: true,
                whatsappNumber: true,
                regency: { select: { name: true } },
                district: { select: { name: true } },
              },
            },
            submissions: {
              where: {
                id: { not: submissionId },
                status: { in: ["approved", "rejected"] },
              },
              orderBy: { reviewedAt: "desc" },
              select: {
                id: true,
                submissionType: true,
                status: true,
                rejectionReason: true,
                reviewedAt: true,
                reviewedByAdmin: { select: { name: true } },
              },
            },
          },
        },
      },
    });

    if (row === null) {
      return null;
    }

    const active = row.supplierProfile.activeSubmission;
    const history: VerificationHistoryEntry[] = [];

    for (const item of row.supplierProfile.submissions) {
      if (item.status !== "pending" && item.reviewedAt !== null) {
        history.push({
          submissionId: item.id,
          submissionType: item.submissionType,
          status: item.status,
          rejectionReason: item.rejectionReason,
          reviewedAt: item.reviewedAt.toISOString(),
          reviewedByAdminName: item.reviewedByAdmin?.name ?? null,
        });
      }
    }

    const revisionDiff =
      row.submissionType === "revision" && active !== null
        ? buildRevisionDiff(
            {
              businessName: active.businessName,
              businessType: active.businessType,
              regencyName: active.regency.name,
              districtName: active.district.name,
              whatsappNumber: active.whatsappNumber,
            },
            {
              businessName: row.businessName,
              businessType: row.businessType,
              regencyName: row.regency.name,
              districtName: row.district.name,
              whatsappNumber: row.whatsappNumber,
            }
          )
        : [];

    return {
      submissionId: row.id,
      supplierProfileId: row.supplierProfileId,
      submissionType: row.submissionType,
      status: row.status,
      businessName: row.businessName,
      businessType: row.businessType,
      regencyName: row.regency.name,
      districtName: row.district.name,
      whatsappNumber: row.whatsappNumber,
      submittedAt: row.createdAt.toISOString(),
      reviewedAt: row.reviewedAt === null ? null : row.reviewedAt.toISOString(),
      rejectionReason: row.rejectionReason,
      files: row.files.map((item) => ({
        fileId: item.fileId,
        mimeType: item.file.mimeType,
        sizeBytes: item.file.sizeBytes,
        sortOrder: item.sortOrder,
        downloadPath: `/api/v1/files/verification/${item.fileId}`,
      })),
      history,
      revisionDiff,
    };
  },

  applyDecision: async ({
    submissionId,
    adminUserId,
    decision,
    reason,
    reviewedAt,
  }) => {
    const prisma = await loadPrisma();

    return await prisma.$transaction(async (tx) => {
      const lockedRows = await tx.$queryRaw<LockedSubmissionRow[]>`
        SELECT "id", "supplier_profile_id", "submission_type", "status"
        FROM "supplier_profile_submissions"
        WHERE "id" = ${submissionId}::uuid
        FOR UPDATE
      `;

      const locked = lockedRows.at(0);

      if (locked === undefined) {
        throw new DomainError({
          code: "NOT_FOUND",
          httpStatus: HTTP_NOT_FOUND,
          safeMessage: "Pengajuan verifikasi tidak ditemukan.",
        });
      }

      if (locked.status !== "pending") {
        throw new DomainError({
          code: "ALREADY_DECIDED",
          httpStatus: HTTP_CONFLICT,
          safeMessage: "Pengajuan verifikasi ini sudah diputuskan.",
        });
      }

      const nextStatus = decision === "approve" ? "approved" : "rejected";

      await tx.supplierProfileSubmission.update({
        where: { id: submissionId },
        data: {
          status: nextStatus,
          reviewedByAdminId: adminUserId,
          reviewedAt,
          rejectionReason: decision === "reject" ? reason : null,
        },
      });

      if (decision === "approve") {
        await tx.supplierProfile.update({
          where: { id: locked.supplier_profile_id },
          data: {
            verificationStatus: "verified",
            activeSubmissionId: submissionId,
          },
        });
      } else if (locked.submission_type === "initial") {
        await tx.supplierProfile.update({
          where: { id: locked.supplier_profile_id },
          data: { verificationStatus: "rejected" },
        });
      }

      return {
        result: {
          submissionId,
          status: nextStatus,
          reviewedAt: reviewedAt.toISOString(),
        },
        supplierProfileId: locked.supplier_profile_id,
        submissionType: locked.submission_type,
      };
    });
  },

  logSecurityEvent,
});
