import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { headers } from "next/headers";
import { ArrowLeft, BadgeCheck, FileText, MapPin, Phone } from "lucide-react";

import { VerificationDecisionPanel } from "@/features/admin/components/verification-decision-panel";
import { DomainError } from "@/lib/errors";
import { auth } from "@/lib/auth";
import { verificationService } from "@/modules/profile/verification-service";

const dateTime = (value: string) => new Date(value).toLocaleString("id-ID", { dateStyle: "long", timeStyle: "short" });

export default async function VerificationDetailPage({ params }: { params: Promise<{ submissionId: string }> }) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");
  if (session.user.role !== "admin") redirect("/profile");
  const { submissionId } = await params;

  const detail = await verificationService
    .getSupplierVerificationDetail({ userId: session.user.id, role: "admin" }, submissionId)
    .catch((error: unknown) => {
      if (error instanceof DomainError && error.code === "NOT_FOUND") notFound();
      throw error;
    });

  return (
    <main className="mx-auto w-full max-w-5xl space-y-6">
      <Link href="/admin" className="text-muted-foreground inline-flex items-center gap-2 text-sm hover:text-foreground"><ArrowLeft className="size-4" /> Kembali ke antrean</Link>
      <header className="space-y-2">
        <p className="text-primary text-xs font-semibold uppercase tracking-[0.16em]">Pemeriksaan pemasok</p>
        <div className="flex flex-wrap items-center gap-3"><h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{detail.businessName}</h1><span className="rounded-full bg-warning px-3 py-1 text-xs font-medium text-warning-foreground">{detail.status === "pending" ? "Menunggu" : detail.status === "approved" ? "Disetujui" : "Ditolak"}</span></div>
        <p className="text-muted-foreground text-sm">{detail.submissionType === "initial" ? "Pengajuan pertama" : "Revisi profil"} · Dikirim {dateTime(detail.submittedAt)}</p>
      </header>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-6">
          <section className="rounded-2xl border bg-card p-5 sm:p-6">
            <h2 className="font-semibold">Informasi usaha</h2>
            <dl className="mt-4 grid gap-4 sm:grid-cols-2">
              <div><dt className="text-muted-foreground text-xs">Nama usaha</dt><dd className="mt-1 text-sm font-medium">{detail.businessName}</dd></div>
              <div><dt className="text-muted-foreground text-xs">Jenis usaha</dt><dd className="mt-1 text-sm font-medium capitalize">{detail.businessType}</dd></div>
              <div><dt className="text-muted-foreground text-xs">Lokasi</dt><dd className="mt-1 flex items-center gap-1.5 text-sm font-medium"><MapPin className="size-4 text-muted-foreground" />{detail.districtName}, {detail.regencyName}</dd></div>
              <div><dt className="text-muted-foreground text-xs">WhatsApp</dt><dd className="mt-1 flex items-center gap-1.5 text-sm font-medium"><Phone className="size-4 text-muted-foreground" />{detail.whatsappNumber}</dd></div>
            </dl>
          </section>
          {detail.revisionDiff.length > 0 && <section className="rounded-2xl border bg-card p-5 sm:p-6"><h2 className="font-semibold">Perubahan dari profil aktif</h2><div className="mt-4 divide-y">{detail.revisionDiff.map((change) => <div key={change.field} className="grid gap-2 py-3 sm:grid-cols-2"><div><p className="text-muted-foreground text-xs">Sebelumnya · {change.field}</p><p className="mt-1 text-sm">{change.previousValue}</p></div><div><p className="text-muted-foreground text-xs">Pengajuan baru</p><p className="mt-1 text-sm font-medium">{change.nextValue}</p></div></div>)}</div></section>}
          <section className="rounded-2xl border bg-card p-5 sm:p-6">
            <h2 className="font-semibold">Berkas pendukung</h2>
            <div className="mt-4 space-y-2">{detail.files.map((file) => <Link key={file.fileId} href={file.downloadPath} className="flex items-center justify-between gap-3 rounded-xl border p-3 transition-colors hover:bg-muted/40"><span className="flex min-w-0 items-center gap-3"><FileText className="text-muted-foreground size-5 shrink-0" /><span className="min-w-0"><span className="block truncate text-sm font-medium">Berkas {file.sortOrder}</span><span className="text-muted-foreground block text-xs">{file.mimeType} · {(file.sizeBytes / 1024 / 1024).toFixed(2)} MB</span></span></span><span className="text-primary text-xs font-semibold">Unduh</span></Link>)}{detail.files.length === 0 && <p className="text-muted-foreground text-sm">Tidak ada berkas terlampir.</p>}</div>
          </section>
          <section className="rounded-2xl border bg-card p-5 sm:p-6">
            <h2 className="font-semibold">Riwayat keputusan</h2>
            {detail.history.length === 0 ? <p className="text-muted-foreground mt-3 text-sm">Belum ada keputusan sebelumnya.</p> : <ol className="mt-4 space-y-4">{detail.history.map((entry) => <li key={entry.submissionId} className="border-l-2 pl-4"><div className="flex flex-wrap items-center gap-2"><span className="text-sm font-medium">{entry.status === "approved" ? "Disetujui" : "Ditolak"}</span><span className="text-muted-foreground text-xs">{dateTime(entry.reviewedAt)}</span></div>{entry.rejectionReason && <p className="text-muted-foreground mt-1 text-sm">{entry.rejectionReason}</p>}<p className="text-muted-foreground mt-1 text-xs">Admin: {entry.reviewedByAdminName ?? "Tidak diketahui"}</p></li>)}</ol>}
          </section>
        </div>
        <aside className="space-y-4"><VerificationDecisionPanel submissionId={detail.submissionId} disabled={detail.status !== "pending"} />{detail.rejectionReason && <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-4"><h2 className="text-sm font-semibold">Alasan penolakan</h2><p className="mt-2 text-sm leading-6">{detail.rejectionReason}</p></div>}<div className="rounded-2xl border p-4"><div className="flex items-center gap-2 text-sm font-medium"><BadgeCheck className="text-primary size-4" /> Pemeriksaan berbasis data</div><p className="text-muted-foreground mt-2 text-xs leading-5">Keputusan disimpan oleh server dan terikat pada ID pengajuan yang sedang ditinjau.</p></div></aside>
      </div>
    </main>
  );
}
