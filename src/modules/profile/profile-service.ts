import { randomUUID } from "node:crypto";

import { Prisma } from "@/generated/prisma/client";

import { DomainError } from "@/lib/errors";
import { logSecurityEvent } from "@/lib/logger";
import type { SecurityLogEntry } from "@/lib/logger";
import type {
  AppUserRole,
  SupplierVerificationStatus,
} from "@/shared/schemas/auth.schema";
import {
  isRequesterProfileComplete,
  normalizeWhatsappNumber,
} from "@/shared/schemas/profile";
import type {
  RequesterProfileInput,
  RequesterType,
  SupplierBusinessType,
  SupplierProfileInput,
} from "@/shared/schemas/profile";

const HTTP_BAD_REQUEST = 400;
const HTTP_FORBIDDEN = 403;
const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;
const MIN_VERIFICATION_FILES = 1;
const MAX_VERIFICATION_FILES = 3;
const SORT_ORDER_ASC = { sortOrder: "asc" } as const;

export interface ProfileActor {
  userId: string;
  role: AppUserRole;
}

export interface SubmissionFileSummary {
  fileId: string;
  mimeType: string;
  sizeBytes: number;
  sortOrder: number;
  downloadPath: string;
}

export interface SupplierSubmissionSummary {
  id: string;
  submissionType: "initial" | "revision";
  status: "pending" | "approved" | "rejected";
  businessName: string;
  businessType: SupplierBusinessType;
  regencyId: string;
  regencyName: string;
  districtId: string;
  districtName: string;
  whatsappNumber: string;
  rejectionReason: string | null;
  createdAt: string;
  reviewedAt: string | null;
  files: SubmissionFileSummary[];
}

export interface SupplierProfileView {
  role: "pemasok";
  verificationStatus: SupplierVerificationStatus;
  hasPendingSubmission: boolean;
  activeProfile: SupplierSubmissionSummary | null;
  latestSubmission: SupplierSubmissionSummary | null;
}

export interface RequesterProfileRecordView {
  id: string;
  name: string;
  requesterType: RequesterType;
  regencyId: string;
  regencyName: string;
  districtId: string;
  districtName: string;
  whatsappNumber: string;
  updatedAt: string;
}

export interface RequesterProfileView {
  role: "peminta";
  isProfileComplete: boolean;
  profile: RequesterProfileRecordView | null;
}

export type UserProfileView = SupplierProfileView | RequesterProfileView;

export interface SubmitSupplierProfileOutput {
  submissionId: string;
  status: "pending";
  verificationStatus: "pending";
  submittedAt: string;
}

export interface SaveRequesterProfileOutput {
  isProfileComplete: boolean;
  profile: RequesterProfileRecordView;
}

export interface ProfileServiceDependencies {
  isValidRegion: (regencyId: string, districtId: string) => Promise<boolean>;
  countOwnedFiles: (ownerUserId: string, fileIds: string[]) => Promise<number>;
  findSupplierProfile: (userId: string) => Promise<SupplierProfileView | null>;
  findRequesterProfile: (
    userId: string,
  ) => Promise<RequesterProfileRecordView | null>;
  createInitialSupplierSubmission: (params: {
    userId: string;
    businessName: string;
    businessType: SupplierBusinessType;
    regencyId: string;
    districtId: string;
    whatsappNumber: string;
    payoutChannel: string;
    payoutAccountNumber: string;
    payoutAccountHolder: string;
    fileIds: string[];
  }) => Promise<SubmitSupplierProfileOutput>;
  upsertRequesterProfile: (params: {
    userId: string;
    name: string;
    requesterType: RequesterType;
    regencyId: string;
    districtId: string;
    whatsappNumber: string;
  }) => Promise<RequesterProfileRecordView>;
  logSecurityEvent: (entry: SecurityLogEntry) => void;
}

const deduplicateFileIds = (fileIds: string[]) => {
  const uniqueIds = new Set<string>();

  for (const id of fileIds) {
    const trimmed = id.trim();

    if (trimmed.length > 0) {
      uniqueIds.add(trimmed);
    }
  }

  return [...uniqueIds];
};

export const createProfileService = (deps: ProfileServiceDependencies) => {
  const assertValidRegion = async (regencyId: string, districtId: string) => {
    const isValid = await deps.isValidRegion(regencyId, districtId);

    if (!isValid) {
      throw new DomainError({
        code: "VALIDATION_ERROR",
        httpStatus: HTTP_BAD_REQUEST,
        safeMessage:
          "Kota/kabupaten atau kecamatan tidak valid atau tidak sesuai.",
        fieldErrors: {
          districtId: ["Kecamatan tidak sesuai dengan kota/kabupaten dipilih."],
        },
      });
    }
  };

  const getProfileForUser = async (actor: ProfileActor) => {
    if (actor.role === "admin") {
      throw new DomainError({
        code: "FORBIDDEN",
        httpStatus: HTTP_FORBIDDEN,
        safeMessage: "Akun Admin tidak memiliki profil usaha.",
      });
    }

    if (actor.role === "peminta") {
      const profile = await deps.findRequesterProfile(actor.userId);

      return {
        role: "peminta",
        isProfileComplete: isRequesterProfileComplete(profile),
        profile,
      } satisfies RequesterProfileView;
    }

    const supplier = await deps.findSupplierProfile(actor.userId);

    if (supplier === null) {
      return {
        role: "pemasok",
        verificationStatus: "unsubmitted",
        hasPendingSubmission: false,
        activeProfile: null,
        latestSubmission: null,
      } satisfies SupplierProfileView;
    }

    return supplier;
  };

  const submitSupplierProfile = async (
    actor: ProfileActor,
    input: SupplierProfileInput,
    requestId: string = randomUUID(),
  ) => {
    if (actor.role !== "pemasok") {
      deps.logSecurityEvent({
        component: "profile",
        actorId: actor.userId,
        event: "profile.supplier_submit.forbidden_role",
        outcome: "denied",
        requestId,
        details: { role: actor.role },
      });

      throw new DomainError({
        code: "FORBIDDEN",
        httpStatus: HTTP_FORBIDDEN,
        safeMessage: "Hanya akun Pemasok yang dapat mengirim profil usaha.",
      });
    }

    await assertValidRegion(input.regencyId, input.districtId);

    const uniqueFileIds = deduplicateFileIds(input.verificationFileIds);

    if (
      uniqueFileIds.length < MIN_VERIFICATION_FILES ||
      uniqueFileIds.length > MAX_VERIFICATION_FILES
    ) {
      throw new DomainError({
        code: "VALIDATION_ERROR",
        httpStatus: HTTP_BAD_REQUEST,
        safeMessage: "Unggah 1 sampai 3 berkas pendukung yang valid.",
        fieldErrors: {
          verificationFileIds: ["Berkas pendukung harus berjumlah 1 sampai 3."],
        },
      });
    }

    const ownedCount = await deps.countOwnedFiles(actor.userId, uniqueFileIds);

    if (ownedCount !== uniqueFileIds.length) {
      deps.logSecurityEvent({
        component: "profile",
        actorId: actor.userId,
        event: "profile.supplier_submit.invalid_file_ownership",
        outcome: "denied",
        requestId,
      });

      throw new DomainError({
        code: "NOT_FOUND",
        httpStatus: HTTP_NOT_FOUND,
        safeMessage: "Berkas pendukung tidak ditemukan.",
      });
    }

    const created = await deps.createInitialSupplierSubmission({
      userId: actor.userId,
      businessName: input.name,
      businessType: input.businessType,
      regencyId: input.regencyId,
      districtId: input.districtId,
      whatsappNumber: normalizeWhatsappNumber(input.whatsapp),
      payoutChannel: input.payoutChannel ?? "",
      payoutAccountNumber: input.payoutAccountNumber ?? "",
      payoutAccountHolder: input.payoutAccountHolder ?? "",
      fileIds: uniqueFileIds,
    });

    deps.logSecurityEvent({
      component: "profile",
      actorId: actor.userId,
      event: "profile.supplier_submit.succeeded",
      outcome: "success",
      requestId,
      details: { submissionId: created.submissionId },
    });

    return created;
  };

  const saveRequesterProfile = async (
    actor: ProfileActor,
    input: RequesterProfileInput,
    requestId: string = randomUUID(),
  ) => {
    if (actor.role !== "peminta") {
      deps.logSecurityEvent({
        component: "profile",
        actorId: actor.userId,
        event: "profile.requester_save.forbidden_role",
        outcome: "denied",
        requestId,
        details: { role: actor.role },
      });

      throw new DomainError({
        code: "FORBIDDEN",
        httpStatus: HTTP_FORBIDDEN,
        safeMessage: "Hanya akun Peminta yang dapat menyimpan profil Peminta.",
      });
    }

    await assertValidRegion(input.regencyId, input.districtId);

    const profile = await deps.upsertRequesterProfile({
      userId: actor.userId,
      name: input.name,
      requesterType: input.requesterType,
      regencyId: input.regencyId,
      districtId: input.districtId,
      whatsappNumber: normalizeWhatsappNumber(input.whatsapp),
    });

    const isProfileComplete = isRequesterProfileComplete(profile);

    deps.logSecurityEvent({
      component: "profile",
      actorId: actor.userId,
      event: "profile.requester_save.succeeded",
      outcome: "success",
      requestId,
      details: { isProfileComplete },
    });

    return { isProfileComplete, profile };
  };

  return {
    getProfileForUser,
    submitSupplierProfile,
    saveRequesterProfile,
  };
};

const SUBMISSION_INCLUDE = {
  regency: { select: { name: true } },
  district: { select: { name: true } },
  files: {
    orderBy: SORT_ORDER_ASC,
    select: {
      fileId: true,
      sortOrder: true,
      file: { select: { mimeType: true, sizeBytes: true } },
    },
  },
};

interface LockedProfileRow {
  id: string;
  verification_status: SupplierVerificationStatus;
}

const loadPrisma = async () => {
  const { prisma } = await import("@/lib/prisma");

  return prisma;
};

export interface RequesterProfileForFreeRequest {
  id: string;
  name: string;
  requesterType: RequesterType;
  regencyId: string;
  regencyName: string;
  districtId: string;
  districtName: string;
  whatsappNumber: string;
}

export interface SupplierVerificationForFreeRequest {
  verificationStatus: SupplierVerificationStatus;
  hasActiveSubmission: boolean;
}

/**
 * Locks and reads the requester's current profile inside the caller's
 * transaction so quota serialization and snapshot reads share one DB view.
 */
export const lockRequesterProfileForFreeRequest = async (
  tx: Prisma.TransactionClient,
  userId: string,
): Promise<RequesterProfileForFreeRequest | null> => {
  const lockedRows = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id"
    FROM "requester_profiles"
    WHERE "user_id" = ${userId}
    FOR UPDATE
  `;

  if (lockedRows.length === 0) {
    return null;
  }

  const profile = await tx.requesterProfile.findUnique({
    where: { userId },
    select: {
      id: true,
      name: true,
      requesterType: true,
      regencyId: true,
      regency: { select: { name: true } },
      districtId: true,
      district: { select: { name: true } },
      whatsappNumber: true,
    },
  });

  if (profile === null) {
    return null;
  }

  return {
    id: profile.id,
    name: profile.name,
    requesterType: profile.requesterType,
    regencyId: profile.regencyId,
    regencyName: profile.regency.name,
    districtId: profile.districtId,
    districtName: profile.district.name,
    whatsappNumber: profile.whatsappNumber,
  };
};

/**
 * Reads the supplier verification state through the profile module and holds
 * a shared lock until the request transaction commits.
 */
export const findSupplierVerificationForFreeRequest = async (
  tx: Prisma.TransactionClient,
  userId: string,
): Promise<SupplierVerificationForFreeRequest | null> => {
  const rows = await tx.$queryRaw<
    {
      verification_status: SupplierVerificationStatus;
      active_submission_id: string | null;
    }[]
  >`
    SELECT "verification_status", "active_submission_id"
    FROM "supplier_profiles"
    WHERE "user_id" = ${userId}
    FOR SHARE
  `;

  const row = rows.at(0);

  if (row === undefined) {
    return null;
  }

  return {
    verificationStatus: row.verification_status,
    hasActiveSubmission: row.active_submission_id !== null,
  };
};

const formatSubmission = (row: {
  id: string;
  submissionType: "initial" | "revision";
  status: "pending" | "approved" | "rejected";
  businessName: string;
  businessType: SupplierBusinessType;
  regencyId: string;
  districtId: string;
  whatsappNumber: string;
  rejectionReason: string | null;
  createdAt: Date;
  reviewedAt: Date | null;
  regency: { name: string };
  district: { name: string };
  files: {
    fileId: string;
    sortOrder: number;
    file: { mimeType: string; sizeBytes: number };
  }[];
}) =>
  ({
    id: row.id,
    submissionType: row.submissionType,
    status: row.status,
    businessName: row.businessName,
    businessType: row.businessType,
    regencyId: row.regencyId,
    regencyName: row.regency.name,
    districtId: row.districtId,
    districtName: row.district.name,
    whatsappNumber: row.whatsappNumber,
    rejectionReason: row.rejectionReason,
    createdAt: row.createdAt.toISOString(),
    reviewedAt: row.reviewedAt === null ? null : row.reviewedAt.toISOString(),
    files: row.files.map((item) => ({
      fileId: item.fileId,
      mimeType: item.file.mimeType,
      sizeBytes: item.file.sizeBytes,
      sortOrder: item.sortOrder,
      downloadPath: `/api/v1/files/verification/${item.fileId}`,
    })),
  }) satisfies SupplierSubmissionSummary;

export const profileService = createProfileService({
  isValidRegion: async (regencyId, districtId) => {
    const prisma = await loadPrisma();

    const count = await prisma.district.count({
      where: {
        id: districtId,
        regencyId,
        isActive: true,
        regency: { isActive: true },
      },
    });

    return count > 0;
  },

  countOwnedFiles: async (ownerUserId, fileIds) => {
    const prisma = await loadPrisma();

    return await prisma.verificationFile.count({
      where: { ownerUserId, id: { in: fileIds } },
    });
  },

  findSupplierProfile: async (userId) => {
    const prisma = await loadPrisma();

    const profile = await prisma.supplierProfile.findUnique({
      where: { userId },
      include: {
        activeSubmission: { include: SUBMISSION_INCLUDE },
        submissions: {
          orderBy: { createdAt: "desc" },
          take: 1,
          include: SUBMISSION_INCLUDE,
        },
      },
    });

    if (profile === null) {
      return null;
    }

    const latestRow = profile.submissions.at(0) ?? null;

    const latestSubmission =
      latestRow === null ? null : formatSubmission(latestRow);

    return {
      role: "pemasok",
      verificationStatus: profile.verificationStatus,
      hasPendingSubmission:
        latestSubmission !== null && latestSubmission.status === "pending",
      activeProfile:
        profile.activeSubmission === null
          ? null
          : formatSubmission(profile.activeSubmission),
      latestSubmission,
    };
  },

  findRequesterProfile: async (userId) => {
    const prisma = await loadPrisma();

    const profile = await prisma.requesterProfile.findUnique({
      where: { userId },
      include: {
        regency: { select: { name: true } },
        district: { select: { name: true } },
      },
    });

    if (profile === null) {
      return null;
    }

    return {
      id: profile.id,
      name: profile.name,
      requesterType: profile.requesterType,
      regencyId: profile.regencyId,
      regencyName: profile.regency.name,
      districtId: profile.districtId,
      districtName: profile.district.name,
      whatsappNumber: profile.whatsappNumber,
      updatedAt: profile.updatedAt.toISOString(),
    };
  },

  createInitialSupplierSubmission: async (params) => {
    const prisma = await loadPrisma();

    return await prisma.$transaction(async (tx) => {
      await tx.supplierProfile.upsert({
        where: { userId: params.userId },
        create: { userId: params.userId, verificationStatus: "unsubmitted" },
        update: {},
      });

      const lockedRows = await tx.$queryRaw<LockedProfileRow[]>`
        SELECT "id", "verification_status"
        FROM "supplier_profiles"
        WHERE "user_id" = ${params.userId}
        FOR UPDATE
      `;

      const locked = lockedRows.at(0);

      if (locked === undefined) {
        throw new Error("Failed to lock supplier profile");
      }

      if (locked.verification_status === "verified") {
        throw new DomainError({
          code: "INVALID_STATE_TRANSITION",
          httpStatus: HTTP_CONFLICT,
          safeMessage:
            "Profil sudah terverifikasi. Gunakan fitur edit profil untuk mengajukan revisi.",
        });
      }

      const pendingCount = await tx.supplierProfileSubmission.count({
        where: { supplierProfileId: locked.id, status: "pending" },
      });

      if (pendingCount > 0) {
        throw new DomainError({
          code: "PENDING_SUBMISSION_EXISTS",
          httpStatus: HTTP_CONFLICT,
          safeMessage:
            "Pengajuan profil sedang menunggu verifikasi dan tidak dapat diubah.",
        });
      }

      const lockedFileRows = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id"
        FROM "verification_files"
        WHERE "id" IN (${Prisma.join(params.fileIds)})
          AND "owner_user_id" = ${params.userId}
        FOR UPDATE
      `;

      const lockedFileIds = lockedFileRows.map((file) => file.id);

      if (lockedFileIds.length !== params.fileIds.length) {
        throw new DomainError({
          code: "NOT_FOUND",
          httpStatus: HTTP_NOT_FOUND,
          safeMessage: "Berkas pendukung tidak ditemukan.",
        });
      }

      const files = params.fileIds.map((fileId, index) => ({
        fileId,
        sortOrder: index + 1,
      }));

      const submission = await tx.supplierProfileSubmission.create({
        data: {
          supplierProfileId: locked.id,
          submissionType: "initial",
          businessName: params.businessName,
          businessType: params.businessType,
          regencyId: params.regencyId,
          districtId: params.districtId,
          whatsappNumber: params.whatsappNumber,
          payoutChannel: params.payoutChannel,
          payoutAccountNumber: params.payoutAccountNumber,
          payoutAccountHolder: params.payoutAccountHolder,
          status: "pending",
          files: { create: files },
        },
        select: { id: true, createdAt: true },
      });

      await tx.supplierProfile.update({
        where: { id: locked.id },
        data: { verificationStatus: "pending" },
      });

      return {
        submissionId: submission.id,
        status: "pending",
        verificationStatus: "pending",
        submittedAt: submission.createdAt.toISOString(),
      };
    });
  },

  upsertRequesterProfile: async (params) => {
    const prisma = await loadPrisma();

    const profile = await prisma.requesterProfile.upsert({
      where: { userId: params.userId },
      create: params,
      update: {
        name: params.name,
        requesterType: params.requesterType,
        regencyId: params.regencyId,
        districtId: params.districtId,
        whatsappNumber: params.whatsappNumber,
      },
      include: {
        regency: { select: { name: true } },
        district: { select: { name: true } },
      },
    });

    return {
      id: profile.id,
      name: profile.name,
      requesterType: profile.requesterType,
      regencyId: profile.regencyId,
      regencyName: profile.regency.name,
      districtId: profile.districtId,
      districtName: profile.district.name,
      whatsappNumber: profile.whatsappNumber,
      updatedAt: profile.updatedAt.toISOString(),
    };
  },

  logSecurityEvent,
});
