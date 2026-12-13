import Link from "next/link";
import { headers } from "next/headers";
import { ArrowRight, ClipboardCheck, Clock3 } from "lucide-react";

import { auth } from "@/lib/auth";
import { verificationService } from "@/modules/profile/verification-service";

export default async function AdminPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session || session.user.role !== "admin") return null;

  const pending = await verificationService.listPendingSupplierVerifications({
    userId: session.user.id,
    role: "admin",
  });

  return (
    <main className="mx-auto w-full max-w-6xl space-y-8">
      <header className="space-y-2">
        <p className="text-primary text-xs font-semibold uppercase tracking-[0.16em]">Operasional Swith</p>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Antrean verifikasi pemasok</h1>
        <p className="text-muted-foreground max-w-2xl text-sm leading-6">Tinjau identitas usaha dan berkas pendukung sebelum pemasok dapat mempublikasikan barang.</p>
      </header>
      <section className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border bg-card p-5"><div className="flex items-center gap-2 text-muted-foreground text-sm"><Clock3 className="size-4" /> Menunggu keputusan</div><p className="mt-3 text-3xl font-semibold tabular-nums">{pending.length}</p></div>
        <div className="rounded-2xl border bg-card p-5"><div className="flex items-center gap-2 text-muted-foreground text-sm"><ClipboardCheck className="size-4" /> Prioritas antrean</div><p className="mt-3 text-sm font-medium">Pengajuan terlama ditampilkan lebih dahulu</p><p className="text-muted-foreground mt-1 text-xs">Urutan mengikuti waktu pengajuan dari server.</p></div>
      </section>
      <section className="overflow-hidden rounded-2xl border bg-card">
        <div className="flex items-center justify-between border-b px-5 py-4"><div><h2 className="font-semibold">Pengajuan masuk</h2><p className="text-muted-foreground mt-1 text-xs">Pengajuan awal dan revisi profil pemasok.</p></div><span className="rounded-full bg-muted px-3 py-1 text-xs font-medium tabular-nums">{pending.length} antrean</span></div>
        {pending.length === 0 ? (
          <div className="px-6 py-16 text-center"><ClipboardCheck className="text-muted-foreground mx-auto size-8" /><h3 className="mt-4 font-semibold">Tidak ada pengguna yang menunggu verifikasi</h3><p className="text-muted-foreground mt-1 text-sm">Pengajuan baru akan muncul di sini setelah pemasok mengirim profil.</p></div>
        ) : (
          <ul className="divide-y">{pending.map((item) => (
            <li key={item.submissionId}><Link href={`/admin/verifications/${item.submissionId}`} className="flex flex-col gap-3 px-5 py-4 transition-colors hover:bg-muted/40 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><p className="font-medium">{item.businessName}</p><span className="rounded-full bg-warning px-2.5 py-1 text-[11px] font-medium text-warning-foreground">Menunggu</span><span className="rounded-full border px-2.5 py-1 text-[11px] text-muted-foreground">{item.submissionType === "initial" ? "Pengajuan pertama" : "Revisi"}</span></div><p className="text-muted-foreground mt-1 text-sm">{item.businessType} · {item.districtName}, {item.regencyName}</p><p className="text-muted-foreground mt-1 text-xs">Dikirim {new Date(item.submittedAt).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" })}</p></div>
              <span className="text-primary inline-flex shrink-0 items-center gap-2 text-sm font-semibold">Tinjau pengajuan <ArrowRight className="size-4" /></span>
            </Link></li>
          ))}</ul>
        )}
      </section>
    </main>
  );
}
