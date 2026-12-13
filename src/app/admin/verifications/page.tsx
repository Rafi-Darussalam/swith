import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { ArrowRight, ClipboardCheck } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { auth } from "@/lib/auth";
import { verificationService } from "@/modules/profile/verification-service";

const formatSubmittedAt = (value: string) =>
  new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));

export default async function SupplierVerificationQueuePage() {
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session) redirect("/login?callbackUrl=%2Fadmin%2Fverifications");
  if (session.user.role !== "admin") redirect("/profile");

  const pending = await verificationService.listPendingSupplierVerifications({
    userId: session.user.id,
    role: "admin",
  });

  return (
    <main className="mx-auto w-full max-w-6xl space-y-7">
      <header className="flex flex-col gap-4 border-b pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-muted-foreground text-sm font-medium">
            Operasional akun
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
            Verifikasi pemasok
          </h1>
          <p className="text-muted-foreground mt-2 max-w-2xl text-sm leading-6">
            Tinjau pengajuan identitas usaha dan berkas pendukung sebelum
            pemasok dapat mempublikasikan barang.
          </p>
        </div>
        <Badge variant="outline" className="w-fit font-normal tabular-nums">
          {pending.length} menunggu
        </Badge>
      </header>

      <section aria-labelledby="queue-heading">
        <div className="mb-3">
          <h2 id="queue-heading" className="font-semibold">
            Antrean pengajuan
          </h2>
          <p className="text-muted-foreground mt-1 text-xs">
            Urut berdasarkan waktu pengajuan, terlama lebih dahulu.
          </p>
        </div>

        {pending.length === 0 ? (
          <div className="flex min-h-64 flex-col items-center justify-center border-y py-12 text-center">
            <ClipboardCheck
              className="text-muted-foreground size-8"
              strokeWidth={1.5}
              aria-hidden="true"
            />
            <h3 className="mt-4 font-medium">
              Tidak ada pengajuan yang menunggu
            </h3>
            <p className="text-muted-foreground mt-1 max-w-sm text-sm">
              Pengajuan baru akan muncul setelah pemasok mengirim profil usaha.
            </p>
            <Button
              render={<Link href="/admin" />}
              variant="outline"
              className="mt-4"
            >
              Kembali ke dashboard
            </Button>
          </div>
        ) : (
          <ul className="divide-y border-y">
            {pending.map((item) => (
              <li key={item.submissionId}>
                <Link
                  href={"/admin/verifications/" + item.submissionId}
                  className="group flex flex-col gap-3 py-4 transition-colors sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium">{item.businessName}</p>
                      <Badge variant="secondary">Menunggu</Badge>
                      <span className="text-muted-foreground text-xs">
                        {item.submissionType === "initial"
                          ? "Pengajuan pertama"
                          : "Revisi"}
                      </span>
                    </div>
                    <p className="text-muted-foreground mt-1 text-sm">
                      {item.businessType} · {item.districtName},{" "}
                      {item.regencyName}
                    </p>
                    <p className="text-muted-foreground mt-1 text-xs tabular-nums">
                      Dikirim {formatSubmittedAt(item.submittedAt)}
                    </p>
                  </div>
                  <span className="text-primary inline-flex shrink-0 items-center gap-2 text-sm font-medium">
                    Tinjau pengajuan
                    <ArrowRight
                      className="size-4 transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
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
