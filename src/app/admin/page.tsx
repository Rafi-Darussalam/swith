import Link from "next/link";
import { headers } from "next/headers";
import { ArrowRight, ClipboardCheck } from "lucide-react";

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
      <header className="space-y-2 border-b pb-6">
        <p className="text-primary text-xs font-semibold uppercase tracking-[0.14em]">Operasional Swith</p>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Verifikasi pemasok</h1>
        <p className="text-muted-foreground max-w-2xl text-sm leading-6">
          Tinjau identitas usaha dan berkas pendukung sebelum pemasok dapat mempublikasikan barang.
        </p>
      </header>

      <section aria-labelledby="verification-queue-heading">
        <div className="mb-4 flex items-end justify-between gap-4">
          <div>
            <h2 id="verification-queue-heading" className="font-semibold">Antrean pengajuan</h2>
            <p className="text-muted-foreground mt-1 text-sm">Pengajuan awal dan revisi profil pemasok.</p>
          </div>
          <p className="text-muted-foreground text-sm tabular-nums">{pending.length} menunggu</p>
        </div>

        {pending.length === 0 ? (
          <div className="border-y py-16 text-center">
            <ClipboardCheck className="text-muted-foreground mx-auto size-8" aria-hidden="true" />
            <h3 className="mt-4 font-semibold">Semua pengajuan sudah ditinjau</h3>
            <p className="text-muted-foreground mt-1 text-sm">Pengajuan baru akan muncul di antrean ini.</p>
          </div>
        ) : (
          <ul className="divide-y border-y">
            {pending.map((item) => (
              <li key={item.submissionId}>
                <Link
                  href={`/admin/verifications/${item.submissionId}`}
                  className="group flex flex-col gap-3 py-5 transition-colors sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <p className="font-medium">{item.businessName}</p>
                      <span className="text-warning-foreground bg-warning rounded-sm px-2 py-0.5 text-[11px] font-medium">Menunggu</span>
                      <span className="text-muted-foreground text-xs">{item.submissionType === "initial" ? "Pengajuan pertama" : "Revisi profil"}</span>
                    </div>
                    <p className="text-muted-foreground text-sm">{item.businessType} · {item.districtName}, {item.regencyName}</p>
                    <p className="text-muted-foreground text-xs">Dikirim {new Date(item.submittedAt).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" })}</p>
                  </div>
                  <span className="text-primary inline-flex shrink-0 items-center gap-2 text-sm font-medium">
                    Tinjau <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
