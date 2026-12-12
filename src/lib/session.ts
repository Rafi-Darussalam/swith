import { headers } from "next/headers";

import type {
  UserRole,
  VerificationStatus,
} from "@/generated/prisma/enums";
import { auth } from "@/lib/auth";
import { DomainError } from "@/lib/errors";
import { logWarn } from "@/lib/logger";
import { prisma } from "@/lib/prisma";

export interface AuthenticatedUser {
  userId: string;
  email: string;
  name: string;
  role: UserRole;
  verificationStatus: VerificationStatus | null;
  isProfileComplete: boolean;
}

export const computeIsRequesterProfileComplete = (
  profile: {
    name: string;
    regencyId: string;
    districtId: string;
    whatsappNumber: string;
  } | null
): boolean => {
  if (!profile) {
    return false;
  }
  return (
    profile.name.trim().length >= 2 &&
    profile.regencyId.trim().length > 0 &&
    profile.districtId.trim().length > 0 &&
    profile.whatsappNumber.trim().length >= 10
  );
};

// SR-034: always resolve role, verificationStatus, and profile completeness directly from DB.
export const getAuthenticatedUser = async (
  requestHeaders?: Headers
): Promise<AuthenticatedUser | null> => {
  const hdrs = requestHeaders ?? (await headers());
  const session = await auth.api.getSession({ headers: hdrs });

  if (!session?.user?.id) {
    return null;
  }

  const dbUser = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      supplierProfile: {
        select: {
          verificationStatus: true,
          activeSubmissionId: true,
        },
      },
      requesterProfile: {
        select: {
          name: true,
          regencyId: true,
          districtId: true,
          whatsappNumber: true,
        },
      },
    },
  });

  if (!dbUser) {
    return null;
  }

  let verificationStatus: VerificationStatus | null = null;
  let isProfileComplete = false;

  if (dbUser.role === "pemasok") {
    verificationStatus =
      dbUser.supplierProfile?.verificationStatus ?? "unsubmitted";
    isProfileComplete =
      verificationStatus === "verified" || verificationStatus === "pending";
  } else if (dbUser.role === "peminta") {
    isProfileComplete = computeIsRequesterProfileComplete(
      dbUser.requesterProfile
    );
  } else if (dbUser.role === "admin") {
    isProfileComplete = true;
  }

  return {
    userId: dbUser.id,
    email: dbUser.email,
    name: dbUser.name,
    role: dbUser.role,
    verificationStatus,
    isProfileComplete,
  };
};

export interface RequireAuthOptions {
  headers?: Headers;
  roles?: readonly UserRole[];
  requireVerifiedSupplier?: boolean;
  requireCompleteRequesterProfile?: boolean;
}

export const requireAuthenticatedUser = async (
  options: RequireAuthOptions = {}
): Promise<AuthenticatedUser> => {
  const user = await getAuthenticatedUser(options.headers);

  if (!user) {
    throw new DomainError({
      code: "UNAUTHENTICATED",
      httpStatus: 401,
      safeMessage: "Silakan login terlebih dahulu.",
    });
  }

  if (options.roles && !options.roles.includes(user.role)) {
    logWarn("security.forbidden_role", {
      userId: user.userId,
      role: user.role,
      allowedRoles: options.roles,
    });
    throw new DomainError({
      code: "FORBIDDEN",
      httpStatus: 403,
      safeMessage: "Anda tidak memiliki izin untuk mengakses tindakan ini.",
    });
  }

  if (
    options.requireVerifiedSupplier &&
    (user.role !== "pemasok" || user.verificationStatus !== "verified")
  ) {
    logWarn("security.supplier_unverified", {
      userId: user.userId,
      verificationStatus: user.verificationStatus,
    });
    throw new DomainError({
      code: "SUPPLIER_UNVERIFIED",
      httpStatus: 403,
      safeMessage:
        "Akun pemasok Anda harus terverifikasi sebelum dapat memposting barang.",
    });
  }

  if (
    options.requireCompleteRequesterProfile &&
    (user.role !== "peminta" || !user.isProfileComplete)
  ) {
    throw new DomainError({
      code: "PROFILE_INCOMPLETE",
      httpStatus: 403,
      safeMessage: "Lengkapi profil Anda terlebih dahulu sebelum melanjutkan.",
    });
  }

  return user;
};
