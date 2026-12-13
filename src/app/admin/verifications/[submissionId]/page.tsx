import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { headers } from "next/headers";
import { ArrowLeft, FileText, MapPin, Phone } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { VerificationDecisionPanel } from "@/features/admin/components/verification-decision-panel";
import { auth } from "@/lib/auth";
import { DomainError } from "@/lib/errors";
import { verificationService } from "@/modules/profile/verification-service";

const dateTime = (value: string) =>
  new Intl.DateTimeFormat("id-ID", {
    dateStyle: "long",
    timeStyle: "short",
  }).format(new Date(value));

export default async function SupplierVerificationDetailPage({
  params,
}: {
  params: Promise<{ submissionId: string }>;
}) {
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session) redirect("/login");
  if (session.user.role !== "admin") redirect("/profile");

  const { submissionId } = await params;
  const detail = await verificationService
    .getSupplierVerificationDetail(
      { userId: session.user.id, role: "admin" },
      submissionId
    )
    .catch((error: unknown) => {
      if (error instanceof DomainError && error.code === "NOT_FOUND") {
        notFound();
      }
      throw error;
    });

  const statusLabel =
    detail.status === "pending"
      ? "Menunggu"
      : detail.status === "approved"
        ? "Disetujui"
        : "Ditolak";

  return (
    <main className="mx-auto w-full max-w-6xl space-y-6">
      <Button
        render={<Link href="/admin/verifications" />}
        variant="ghost"
        className="-ml-3"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Kembali ke antrean
      </Button>

      <header className="border-b pb-6">
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-muted-foreground text-sm">Pemeriksaan pemasok</p>
          <Badge variant={detail.status === "rejected" ? "destructive" : "secondary"}>
            {statusLabel}
          </Badge>
          <span className="text-muted-foreground text-xs">
            {detail.submissionType === "initial"
              ? "Pengajuan pertama"
              : "Revisi profil"}
          </span>
        </div>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
          {detail.businessName}
        </h1>
        <p className="text-muted-foreground mt-2 text-sm tabular-nums">
          Dikirim {dateTime(detail.submittedAt)}
          {detail.reviewedAt
            ? " · Diputuskan " + dateTime(detail.reviewedAt)
            : ""}
        </p>
      </header>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-7">
          <section>
            <h2 className="font-semibold">Informasi usaha</h2>
            <dl className="mt-4 grid gap-x-8 gap-y-5 border-y py-5 sm:grid-cols-2">
              <div>
                <dt className="text-muted-foreground text-xs">Nama usaha</dt>
                <dd className="mt-1 text-sm font-medium">
                  {detail.businessName}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground text-xs">Jenis usaha</dt>
                <dd className="mt-1 text-sm font-medium capitalize">
                  {detail.businessType}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground text-xs">Lokasi</dt>
                <dd className="mt-1 flex items-center gap-2 text-sm font-medium">
                  <MapPin className="text-muted-foreground size-4" />
                  {detail.districtName}, {detail.regencyName}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground text-xs">WhatsApp</dt>
                <dd className="mt-1 flex items-center gap-2 text-sm font-medium">
                  <Phone className="text-muted-foreground size-4" />
                  {detail.whatsappNumber}
                </dd>
              </div>
            </dl>
            <p className="text-muted-foreground mt-2 text-xs">
              Informasi kontak ini hanya tersedia pada area Admin.
            </p>
          </section>

          {detail.revisionDiff.length > 0 ? (
            <section>
              <h2 className="font-semibold">Perubahan dari profil aktif</h2>
              <div className="mt-3 divide-y border-y">
                {detail.revisionDiff.map((change) => (
                  <div
                    key={change.field}
                    className="grid gap-3 py-3 sm:grid-cols-2"
                  >
                    <div>
                      <p className="text-muted-foreground text-xs">
                        Sebelumnya · {change.field}
                      </p>
                      <p className="mt-1 text-sm">{change.previousValue}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-xs">
                        Pengajuan baru
                      </p>
                      <p className="mt-1 text-sm font-medium">
                        {change.nextValue}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          <section>
            <h2 className="font-semibold">Berkas pendukung</h2>
            <div className="mt-3 divide-y border-y">
              {detail.files.map((file) => (
                <Link
                  key={file.fileId}
                  href={file.downloadPath}
                  className="flex items-center justify-between gap-3 py-3"
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <FileText
                      className="text-muted-foreground size-5 shrink-0"
                      aria-hidden="true"
                    />
                    <span className="min-w-0">
                      <span className="block text-sm font-medium">
                        Berkas {file.sortOrder}
                      </span>
                      <span className="text-muted-foreground block text-xs">
                        {file.mimeType} ·{" "}
                        {(file.sizeBytes / 1024 / 1024).toFixed(2)} MB
                      </span>
                    </span>
                  </span>
                  <span className="text-primary text-xs font-medium">
                    Unduh
                  </span>
                </Link>
              ))}
              {detail.files.length === 0 ? (
                <p className="text-muted-foreground py-3 text-sm">
                  Tidak ada berkas terlampir.
                </p>
              ) : null}
            </div>
          </section>

          <section>
            <h2 className="font-semibold">Riwayat keputusan</h2>
            {detail.history.length === 0 ? (
              <p className="text-muted-foreground mt-3 border-y py-4 text-sm">
                Belum ada keputusan sebelumnya.
              </p>
            ) : (
              <ol className="mt-3 divide-y border-y">
                {detail.history.map((entry) => (
                  <li key={entry.submissionId} className="py-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        variant={
                          entry.status === "approved"
                            ? "secondary"
                            : "destructive"
                        }
                      >
                        {entry.status === "approved" ? "Disetujui" : "Ditolak"}
                      </Badge>
                      <span className="text-muted-foreground text-xs">
                        {dateTime(entry.reviewedAt)}
                      </span>
                    </div>
                    {entry.rejectionReason ? (
                      <p className="mt-2 text-sm leading-6">
                        {entry.rejectionReason}
                      </p>
                    ) : null}
                    <p className="text-muted-foreground mt-1 text-xs">
                      Admin: {entry.reviewedByAdminName ?? "Tidak diketahui"}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>

        <aside className="min-w-0 lg:sticky lg:top-6 lg:self-start">
          <VerificationDecisionPanel
            submissionId={detail.submissionId}
            disabled={detail.status !== "pending"}
          />
          {detail.rejectionReason ? (
            <>
              <Separator className="my-5" />
              <section>
                <h2 className="text-sm font-semibold">Alasan penolakan</h2>
                <p className="text-muted-foreground mt-2 text-sm leading-6">
                  {detail.rejectionReason}
                </p>
              </section>
            </>
          ) : null}
        </aside>
      </div>
    </main>
  );
}
