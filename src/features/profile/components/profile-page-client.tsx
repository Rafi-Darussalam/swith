"use client";

import type { VerificationStatus } from "@/components/shared/status-badge";

import { RequesterProfileForm } from "./requester-profile-form";
import { SupplierProfileForm } from "./supplier-profile-form";

type ProfileRole = "supplier" | "requester";

interface ProfilePageClientProps {
  role?: ProfileRole;
}

export const ProfilePageClient = ({
  role = "supplier",
}: ProfilePageClientProps) => {
  const supplierStatus: VerificationStatus = "incomplete";

  return (
    <div className="mx-auto w-full max-w-xl px-4 pt-6 pb-28">
      {role === "requester" ? (
        <RequesterProfileForm />
      ) : (
        <SupplierProfileForm
          status={supplierStatus}
          rejectionReason="Foto tempat usaha buram. Mohon unggah foto tampak depan yang jelas."
        />
      )}
    </div>
  );
};
