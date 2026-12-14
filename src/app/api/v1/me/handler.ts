import { NextResponse } from "next/server";

import {
  getDefaultRedirectPath,
  resolvePostLoginRedirect,
} from "@/shared/schemas/auth.schema";
import type {
  AppUserRole,
  SupplierVerificationStatus,
} from "@/shared/schemas/auth.schema";

const NO_STORE_CACHE_CONTROL = "no-store, private";

export interface MeSessionIdentity {
  userId: string;
}

export interface MeUserRecord {
  id: string;
  email: string;
  name: string;
  role: AppUserRole;
  supplierProfile: {
    verificationStatus: SupplierVerificationStatus;
  } | null;
  requesterProfile: {
    name: string;
    regencyId: string;
    districtId: string;
    whatsappNumber: string;
  } | null;
}

export interface MeRouteDependencies {
  getSession: (
    headers: Headers,
  ) => Promise<MeSessionIdentity | null> | MeSessionIdentity | null;
  findUserById: (
    userId: string,
  ) => Promise<MeUserRecord | null> | MeUserRecord | null;
}

const isRequesterProfileComplete = (
  profile: MeUserRecord["requesterProfile"],
) => {
  if (profile === null) {
    return false;
  }

  return (
    profile.name.trim().length > 0 &&
    profile.regencyId.trim().length > 0 &&
    profile.districtId.trim().length > 0 &&
    profile.whatsappNumber.trim().length > 0
  );
};

const buildUnauthenticatedResponse = () =>
  NextResponse.json(
    {
      error: {
        code: "UNAUTHENTICATED",
        message: "Silakan login terlebih dahulu.",
      },
    },
    {
      status: 401,
      headers: {
        "Cache-Control": NO_STORE_CACHE_CONTROL,
      },
    },
  );

export const createMeRouteHandler = (deps: MeRouteDependencies) => {
  const GET = async (request: Request) => {
    const session = await deps.getSession(request.headers);

    if (session === null) {
      return buildUnauthenticatedResponse();
    }

    const user = await deps.findUserById(session.userId);

    if (user === null) {
      return buildUnauthenticatedResponse();
    }

    const verificationStatus =
      user.role === "pemasok"
        ? (user.supplierProfile?.verificationStatus ?? "unsubmitted")
        : null;

    const isProfileComplete =
      user.role === "peminta"
        ? isRequesterProfileComplete(user.requesterProfile)
        : null;

    const callbackUrl = new URL(request.url).searchParams.get("callbackUrl");

    const defaultRedirectPath = getDefaultRedirectPath(
      user.role,
      verificationStatus,
    );

    const redirectPath = resolvePostLoginRedirect({
      callbackUrl,
      role: user.role,
      supplierVerificationStatus: verificationStatus,
    });

    return NextResponse.json(
      {
        data: {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          verificationStatus,
          isProfileComplete,
          defaultRedirectPath,
          redirectPath,
        },
      },
      {
        status: 200,
        headers: {
          "Cache-Control": NO_STORE_CACHE_CONTROL,
        },
      },
    );
  };

  return { GET };
};
