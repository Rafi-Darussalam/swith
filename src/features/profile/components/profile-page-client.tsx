"use client";

import type { VerificationStatus } from "@/components/shared/status-badge";
import type { SupplierVerificationStatus } from "@/shared/schemas/auth.schema";
import type { UserProfileView } from "@/modules/profile/profile-service";

import { RequesterProfileForm } from "./requester-profile-form";
import { SupplierProfileForm } from "./supplier-profile-form";

interface ProfilePageClientProps {
  profile: UserProfileView;
}

const VERIFICATION_STATUS: Record<
  SupplierVerificationStatus,
  VerificationStatus
> = {
  unsubmitted: "incomplete",
  pending: "pending",
  verified: "verified",
  rejected: "rejected",
};

export const ProfilePageClient = ({ profile }: ProfilePageClientProps) => {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 pt-4 pb-28 md:px-6 md:pt-8 md:pb-12">
      {profile.role === "peminta" ? (
        <RequesterProfileForm profile={profile} />
      ) : (
        <SupplierProfileForm
          profile={profile}
          status={VERIFICATION_STATUS[profile.verificationStatus]}
        />
      )}
    </div>
  );
};
