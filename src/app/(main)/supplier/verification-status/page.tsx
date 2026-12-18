import { AlertCircle, CheckCircle2, Clock, FileCheck2 } from "lucide-react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { StatusBadge } from "@/components/shared/status-badge";
import type { VerificationStatus } from "@/components/shared/status-badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { profileService } from "@/modules/profile/profile-service";
import type { SupplierVerificationStatus } from "@/shared/schemas/auth.schema";

export const metadata: Metadata = {
  title: "Status Verifikasi Pemasok | Swith",
  description:
    "Pantau status verifikasi akun pemasok Anda sebelum mulai memposting barang di Swith.",
};

const VERIFICATION_BADGE_STATUS: Record<
  SupplierVerificationStatus,
  VerificationStatus
> = {
  unsubmitted: "incomplete",
  pending: "pending",
  verified: "verified",
  rejected: "rejected",
};

const PROFILE_CTA_LABELS: Record<
  Exclude<SupplierVerificationStatus, "verified">,
  string
> = {
  unsubmitted: "Lengkapi Profil & Kirim Verifikasi",
  pending: "Lihat Profil Usaha",
  rejected: "Perbaiki & Kirim Ulang Verifikasi",
};

const SupplierVerificationStatusContent = async () => {
  const session = await auth.api.getSession({ headers: await headers() });

  if (session === null) {
    redirect("/login?callbackUrl=/supplier/verification-status");
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true },
  });

  if (user === null) {
    redirect("/login?callbackUrl=/supplier/verification-status");
  }

  if (user.role !== "pemasok") {
    redirect("/");
  }

  const profile = await profileService.getProfileForUser({
    userId: session.user.id,
    role: user.role,
  });

  if (profile.role !== "pemasok") {
    redirect("/");
  }

  const status = profile.verificationStatus;
  const badgeStatus = VERIFICATION_BADGE_STATUS[status];
  const latestSubmission = profile.latestSubmission;

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 px-4 pt-4 pb-28 md:px-6 md:pt-8 md:pb-12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-lg font-semibold tracking-tight">
            Status Verifikasi Pemasok
          </h1>
          <p className="text-muted-foreground text-sm">
            Pantau proses verifikasi akun usaha Anda untuk mulai memposting
            barang di Swith.
          </p>
        </div>
        <StatusBadge status={badgeStatus} />
      </div>

      {status === "unsubmitted" && (
        <Alert>
          <FileCheck2 className="size-4" aria-hidden="true" />
          <AlertTitle>Profil Usaha Belum Diajukan</AlertTitle>
          <AlertDescription>
            Lengkapi data usaha dan unggah 1–3 berkas pendukung (JPG, PNG, atau
            PDF) di halaman profil untuk mengajukan verifikasi Admin.
          </AlertDescription>
        </Alert>
      )}

      {status === "pending" && (
        <Alert>
          <Clock className="size-4" aria-hidden="true" />
          <AlertTitle>Menunggu Verifikasi Admin</AlertTitle>
          <AlertDescription>
            Pengajuan verifikasi profil usaha Anda sedang ditinjau oleh Admin.
            Anda dapat mulai memposting barang setelah pengajuan disetujui.
          </AlertDescription>
        </Alert>
      )}

      {status === "rejected" && (
        <Alert variant="destructive">
          <AlertCircle className="size-4" aria-hidden="true" />
          <AlertTitle>Pengajuan Verifikasi Ditolak</AlertTitle>
          <AlertDescription>
            {latestSubmission?.rejectionReason ??
              "Berkas atau data usaha perlu diperbaiki. Silakan perbarui data di halaman profil lalu kirim ulang verifikasi."}
          </AlertDescription>
        </Alert>
      )}

      {status === "verified" && (
        <Alert>
          <CheckCircle2 className="text-primary size-4" aria-hidden="true" />
          <AlertTitle>Akun Pemasok Terverifikasi</AlertTitle>
          <AlertDescription>
            Selamat! Profil usaha Anda telah disetujui. Anda kini dapat
            memposting dan mengelola barang di Swith.
          </AlertDescription>
        </Alert>
      )}

      {latestSubmission !== null && (
        <section className="border-border bg-card space-y-3 rounded-xl border p-4 sm:p-5">
          <h2 className="text-sm font-semibold">
            Ringkasan Pengajuan Terakhir
          </h2>
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-muted-foreground text-xs">Nama Usaha</dt>
              <dd className="font-medium">{latestSubmission.businessName}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground text-xs">Jumlah Berkas</dt>
              <dd className="font-medium">
                {latestSubmission.files.length} berkas pendukung
              </dd>
            </div>
          </dl>
        </section>
      )}

      <div className="flex flex-wrap items-center gap-3">
        {status === "verified" ? (
          <>
            <Link href="/supplier/listings" className={buttonVariants()}>
              Kelola Listing Saya
            </Link>
            <Link
              href="/supplier/listings/new"
              className={buttonVariants({ variant: "outline" })}
            >
              Buat Listing Baru
            </Link>
          </>
        ) : (
          <Link href="/profile" className={buttonVariants()}>
            {PROFILE_CTA_LABELS[status]}
          </Link>
        )}
      </div>
    </div>
  );
};

export default function SupplierVerificationStatusPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto w-full max-w-3xl px-4 pt-4 pb-28 md:px-6 md:pt-8 md:pb-12">
          <p className="text-muted-foreground text-sm">
            Memuat status verifikasi pemasok...
          </p>
        </div>
      }
    >
      <SupplierVerificationStatusContent />
    </Suspense>
  );
}
