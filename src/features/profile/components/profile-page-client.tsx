"use client";

import type { VerificationStatus } from "@/components/shared/status-badge";
import { StatusBadge } from "@/components/shared/status-badge";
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
  const isSupplier = profile.role === "pemasok";

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-28 pt-8 sm:px-6 lg:px-8 lg:pb-16">
      <header className="mb-7 flex flex-col gap-4 border-b pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-muted-foreground text-sm font-medium">
            Pengaturan akun
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
            Informasi profil
          </h1>
          <p className="text-muted-foreground mt-2 max-w-2xl text-sm leading-6">
            {isSupplier
              ? "Kelola data usaha dan pantau proses verifikasi pemasok."
              : "Lengkapi informasi peminta untuk menggunakan fitur transaksi."}
          </p>
        </div>
        {isSupplier ? (
          <StatusBadge
            status={VERIFICATION_STATUS[profile.verificationStatus]}
          />
        ) : null}
      </header>

      {profile.role === "pemasok" ? (
        <SupplierProfileForm
          profile={profile}
          status={VERIFICATION_STATUS[profile.verificationStatus]}
        />
      ) : (
        <RequesterProfileForm profile={profile} />
      )}
    </div>
  );
};
