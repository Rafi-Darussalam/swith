import type {
  UserRole,
  VerificationStatus,
} from "@/generated/prisma/enums";
import type {
  RequesterProfileInput,
  SupplierProfileInput,
} from "@/features/profile/schemas";
import { DomainError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { computeIsRequesterProfileComplete } from "@/lib/session";

const assertValidRegion = async (
  regencyId: string,
  districtId: string
): Promise<void> => {
  const district = await prisma.district.findFirst({
    where: {
      id: districtId,
      regencyId,
      isActive: true,
      regency: { isActive: true },
    },
    select: { id: true },
  });

  if (!district) {
    throw new DomainError({
      code: "VALIDATION_ERROR",
      httpStatus: 400,
      safeMessage: "Wilayah kota/kabupaten dan kecamatan tidak valid.",
      fieldErrors: {
        districtId: ["Kecamatan tidak sesuai dengan kota/kabupaten yang dipilih"],
      },
    });
  }
};

export interface SupplierProfileView {
  role: "pemasok";
  verificationStatus: VerificationStatus;
  activeSubmission: {
    id: string;
    businessName: string;
    businessType: string;
    regencyId: string;
    regencyName: string;
    districtId: string;
    districtName: string;
    whatsappNumber: string;
    payoutChannel: string;
    payoutAccountNumber: string;
    payoutAccountHolder: string;
    fileIds: string[];
  } | null;
  latestSubmission: {
    id: string;
    status: string;
    businessName: string;
    businessType: string;
    regencyId: string;
    regencyName: string;
    districtId: string;
    districtName: string;
    whatsappNumber: string;
    payoutChannel: string;
    payoutAccountNumber: string;
    payoutAccountHolder: string;
    rejectionReason: string | null;
    reviewedAt: Date | null;
    createdAt: Date;
    fileIds: string[];
  } | null;
}

export interface RequesterProfileView {
  role: "peminta";
  isProfileComplete: boolean;
  profile: {
    id: string;
    name: string;
    requesterType: string;
    regencyId: string;
    regencyName: string;
    districtId: string;
    districtName: string;
    whatsappNumber: string;
  } | null;
}

export const getMyProfile = async (
  userId: string,
  role: UserRole
): Promise<SupplierProfileView | RequesterProfileView> => {
  if (role === "pemasok") {
    const profile = await prisma.supplierProfile.findUnique({
      where: { userId },
      select: {
        verificationStatus: true,
        activeSubmission: {
          select: {
            id: true,
            businessName: true,
            businessType: true,
            regencyId: true,
            regency: { select: { name: true } },
            districtId: true,
            district: { select: { name: true } },
            whatsappNumber: true,
            payoutChannel: true,
            payoutAccountNumber: true,
            payoutAccountHolder: true,
            files: {
              orderBy: { sortOrder: "asc" },
              select: { fileId: true },
            },
          },
        },
        submissions: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: {
            id: true,
            status: true,
            businessName: true,
            businessType: true,
            regencyId: true,
            regency: { select: { name: true } },
            districtId: true,
            district: { select: { name: true } },
            whatsappNumber: true,
            payoutChannel: true,
            payoutAccountNumber: true,
            payoutAccountHolder: true,
            rejectionReason: true,
            reviewedAt: true,
            createdAt: true,
            files: {
              orderBy: { sortOrder: "asc" },
              select: { fileId: true },
            },
          },
        },
      },
    });

    const active = profile?.activeSubmission ?? null;
    const latest = profile?.submissions[0] ?? null;

    return {
      role: "pemasok",
      verificationStatus: profile?.verificationStatus ?? "unsubmitted",
      activeSubmission: active
        ? {
            id: active.id,
            businessName: active.businessName,
            businessType: active.businessType,
            regencyId: active.regencyId,
            regencyName: active.regency.name,
            districtId: active.districtId,
            districtName: active.district.name,
            whatsappNumber: active.whatsappNumber,
            payoutChannel: active.payoutChannel,
            payoutAccountNumber: active.payoutAccountNumber,
            payoutAccountHolder: active.payoutAccountHolder,
            fileIds: active.files.map((item) => item.fileId),
          }
        : null,
      latestSubmission: latest
        ? {
            id: latest.id,
            status: latest.status,
            businessName: latest.businessName,
            businessType: latest.businessType,
            regencyId: latest.regencyId,
            regencyName: latest.regency.name,
            districtId: latest.districtId,
            districtName: latest.district.name,
            whatsappNumber: latest.whatsappNumber,
            payoutChannel: latest.payoutChannel,
            payoutAccountNumber: latest.payoutAccountNumber,
            payoutAccountHolder: latest.payoutAccountHolder,
            rejectionReason: latest.rejectionReason,
            reviewedAt: latest.reviewedAt,
            createdAt: latest.createdAt,
            fileIds: latest.files.map((item) => item.fileId),
          }
        : null,
    };
  }

  if (role === "peminta") {
    const profile = await prisma.requesterProfile.findUnique({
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

    return {
      role: "peminta",
      isProfileComplete: computeIsRequesterProfileComplete(profile),
      profile: profile
        ? {
            id: profile.id,
            name: profile.name,
            requesterType: profile.requesterType,
            regencyId: profile.regencyId,
            regencyName: profile.regency.name,
            districtId: profile.districtId,
            districtName: profile.district.name,
            whatsappNumber: profile.whatsappNumber,
          }
        : null,
    };
  }

  throw new DomainError({
    code: "FORBIDDEN",
    httpStatus: 403,
    safeMessage: "Akun admin tidak memiliki profil usaha.",
  });
};

export interface SubmitSupplierProfileOutput {
  submissionId: string;
  verificationStatus: "pending";
}

// US-103: submit initial supplier profile or resubmit after rejection (US-105 revision deferred to post-MVP).
export const submitSupplierProfile = async (
  userId: string,
  input: SupplierProfileInput
): Promise<SubmitSupplierProfileOutput> => {
  await assertValidRegion(input.regencyId, input.districtId);

  return await prisma.$transaction(async (tx) => {
    const supplierProfile = await tx.supplierProfile.upsert({
      where: { userId },
      create: { userId, verificationStatus: "unsubmitted" },
      update: {},
      select: { id: true, verificationStatus: true },
    });

    // Lock the supplier_profiles row to serialize concurrent submissions (SR-039).
    await tx.$queryRaw`
      SELECT "id" FROM "supplier_profiles" WHERE "id" = ${supplierProfile.id}::uuid FOR UPDATE
    `;

    const currentProfile = await tx.supplierProfile.findUnique({
      where: { id: supplierProfile.id },
      select: { id: true, verificationStatus: true },
    });

    if (!currentProfile) {
      throw new DomainError({
        code: "NOT_FOUND",
        httpStatus: 404,
        safeMessage: "Profil pemasok tidak ditemukan.",
      });
    }

    if (currentProfile.verificationStatus === "pending") {
      throw new DomainError({
        code: "PENDING_SUBMISSION_EXISTS",
        httpStatus: 409,
        safeMessage:
          "Pengajuan profil Anda sedang menunggu verifikasi dan tidak dapat diubah.",
      });
    }

    if (currentProfile.verificationStatus === "verified") {
      // shortcut: US-105 profile revision for verified suppliers is post-MVP; add revision branch when US-105 is scheduled.
      throw new DomainError({
        code: "INVALID_STATE_TRANSITION",
        httpStatus: 409,
        safeMessage: "Profil pemasok Anda sudah terverifikasi.",
      });
    }

    // SR-037: every attached file must exist and belong to the authenticated supplier.
    const ownedFiles = await tx.verificationFile.findMany({
      where: {
        id: { in: input.fileIds },
        ownerUserId: userId,
      },
      select: { id: true },
    });

    if (ownedFiles.length !== input.fileIds.length) {
      throw new DomainError({
        code: "VALIDATION_ERROR",
        httpStatus: 400,
        safeMessage: "Berkas pendukung tidak ditemukan atau tidak valid.",
        fieldErrors: {
          fileIds: ["Pastikan seluruh berkas pendukung valid dan milik akun Anda"],
        },
      });
    }

    const submission = await tx.supplierProfileSubmission.create({
      data: {
        supplierProfileId: currentProfile.id,
        submissionType: "initial",
        businessName: input.businessName,
        businessType: input.businessType,
        regencyId: input.regencyId,
        districtId: input.districtId,
        whatsappNumber: input.whatsappNumber,
        payoutChannel: input.payoutChannel,
        payoutAccountNumber: input.payoutAccountNumber,
        payoutAccountHolder: input.payoutAccountHolder,
        status: "pending",
        files: {
          create: input.fileIds.map((fileId, index) => ({
            fileId,
            sortOrder: index + 1,
          })),
        },
      },
      select: { id: true },
    });

    await tx.supplierProfile.update({
      where: { id: currentProfile.id },
      data: { verificationStatus: "pending" },
    });

    return {
      submissionId: submission.id,
      verificationStatus: "pending",
    };
  });
};

export interface SaveRequesterProfileOutput {
  id: string;
  isProfileComplete: true;
}

export const saveRequesterProfile = async (
  userId: string,
  input: RequesterProfileInput
): Promise<SaveRequesterProfileOutput> => {
  await assertValidRegion(input.regencyId, input.districtId);

  const saved = await prisma.requesterProfile.upsert({
    where: { userId },
    create: {
      userId,
      name: input.name,
      requesterType: input.requesterType,
      regencyId: input.regencyId,
      districtId: input.districtId,
      whatsappNumber: input.whatsappNumber,
    },
    update: {
      name: input.name,
      requesterType: input.requesterType,
      regencyId: input.regencyId,
      districtId: input.districtId,
      whatsappNumber: input.whatsappNumber,
    },
    select: { id: true },
  });

  return {
    id: saved.id,
    isProfileComplete: true,
  };
};
