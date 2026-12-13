import type { VerificationStatus } from "@/components/shared/status-badge";
import type { SupplierVerificationStatus } from "@/shared/schemas/auth.schema";
import type { UserProfileView } from "@/modules/profile/profile-service";

import { RequesterProfileForm } from "./requester-profile-form";
import { SupplierProfileForm } from "./supplier-profile-form";

interface ProfilePageClientProps {
  profile: UserProfileView;
}

const VERIFICATION_STATUS: Record<SupplierVerificationStatus, VerificationStatus> = {
  unsubmitted: "incomplete",
  pending: "pending",
  verified: "verified",
  rejected: "rejected",
};

export const ProfilePageClient = ({ profile }: ProfilePageClientProps) => (
  <div className="mx-auto w-full max-w-5xl px-4 pb-28 pt-8 sm:px-6 sm:pt-10 lg:px-8 lg:pb-16">
    <div className="mb-8 border-b pb-6">
      <p className="text-primary text-xs font-semibold uppercase tracking-[0.16em]">Pengaturan akun</p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">Kelola informasi akun</h1>
      <p className="text-muted-foreground mt-2 max-w-2xl text-sm leading-6">Kelola informasi akun dan data usaha untuk menggunakan Swith dengan lebih mudah.</p>
    </div>
    {profile.role === "peminta" ? (
      <RequesterProfileForm profile={profile} />
    ) : (
      <SupplierProfileForm profile={profile} status={VERIFICATION_STATUS[profile.verificationStatus]} />
    )}
  </div>
);
