"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { decideSupplierVerificationAction } from "@/modules/profile/actions";

export function VerificationDecisionPanel({ submissionId, disabled }: { submissionId: string; disabled: boolean }) {
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [confirmation, setConfirmation] = useState<"approve" | "reject" | null>(null);

  const decide = async (decision: "approve" | "reject") => {
    setError(null);
    setPending(true);
    try {
      const result = await decideSupplierVerificationAction({
        submissionId,
        decision,
        ...(decision === "reject" ? { reason } : {}),
      });
      if (!result.ok) {
        setError(result.error.message);
        return;
      }
      router.replace("/admin");
      router.refresh();
    } catch {
      setError("Keputusan tidak dapat dikirim. Silakan coba lagi.");
    } finally {
      setPending(false);
    }
  };

  return (
    <section className="rounded-2xl border bg-card p-5 sm:p-6">
      <h2 className="font-semibold">Keputusan verifikasi</h2>
      <p className="text-muted-foreground mt-1 text-sm">Pastikan data dan berkas sudah diperiksa sebelum memberikan keputusan.</p>
      {error && <p role="alert" className="mt-4 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
      {!disabled ? (
        <div className="mt-5 space-y-4">
          <label className="block space-y-2">
            <span className="text-sm font-medium">Alasan penolakan <span className="text-muted-foreground font-normal">(wajib jika menolak)</span></span>
            <textarea value={reason} onChange={(event) => setReason(event.target.value)} maxLength={500} rows={3} placeholder="Jelaskan bagian yang perlu diperbaiki (10–500 karakter)." className="w-full resize-y rounded-xl border bg-background px-3 py-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" />
            <span className="text-muted-foreground block text-right text-xs tabular-nums">{reason.length}/500</span>
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button disabled={pending} onClick={() => setConfirmation("approve")} className="sm:flex-1"><Check className="size-4" /> {pending ? "Memproses..." : "Setujui pemasok"}</Button>
            <Button disabled={pending || reason.trim().length < 10} onClick={() => setConfirmation("reject")} variant="destructive" className="sm:flex-1"><X className="size-4" /> Tolak pengajuan</Button>
          </div>
          {confirmation && (
            <div className="rounded-xl border bg-muted/40 p-4" role="group" aria-label="Konfirmasi keputusan">
              <p className="text-sm font-medium">{confirmation === "approve" ? "Setujui pengajuan pemasok ini?" : "Tolak pengajuan pemasok ini?"}</p>
              <p className="text-muted-foreground mt-1 text-xs">Keputusan akan dicatat dan tidak dapat diubah dari halaman ini.</p>
              <div className="mt-3 flex gap-2">
                <Button size="sm" disabled={pending} onClick={() => void decide(confirmation)}>{pending ? "Menyimpan..." : "Ya, konfirmasi"}</Button>
                <Button size="sm" variant="outline" disabled={pending} onClick={() => setConfirmation(null)}>Batal</Button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <p className="mt-4 rounded-lg bg-muted p-3 text-sm">Pengajuan ini sudah diputuskan. Keputusan tidak dapat diubah.</p>
      )}
    </section>
  );
}
