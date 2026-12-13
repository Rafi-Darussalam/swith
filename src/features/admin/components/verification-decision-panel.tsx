"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, X } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { decideSupplierVerificationAction } from "@/modules/profile/actions";

interface VerificationDecisionPanelProps {
  submissionId: string;
  disabled: boolean;
}

export function VerificationDecisionPanel({
  submissionId,
  disabled,
}: VerificationDecisionPanelProps) {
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
        ...(decision === "reject" ? { reason: reason.trim() } : {}),
      });

      if (!result.ok) {
        setError(result.error.message);
        setConfirmation(null);
        return;
      }

      router.replace("/admin/verifications");
      router.refresh();
    } catch {
      setError("Keputusan tidak dapat dikirim. Silakan coba lagi.");
    } finally {
      setPending(false);
    }
  };

  return (
    <section className="border-t pt-5">
      <h2 className="font-semibold">Keputusan verifikasi</h2>
      <p className="text-muted-foreground mt-1 text-sm leading-6">
        Periksa informasi dan berkas sebelum menyetujui atau menolak pengajuan.
      </p>

      {error ? (
        <Alert variant="destructive" className="mt-4">
          <AlertTitle>Keputusan gagal disimpan</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      {disabled ? (
        <p className="text-muted-foreground mt-4 border-y py-3 text-sm">
          Pengajuan ini sudah diputuskan. Keputusan tidak dapat diubah.
        </p>
      ) : (
        <div className="mt-5 space-y-4">
          <Field>
            <FieldLabel htmlFor="verification-reason">
              Alasan penolakan
              <span className="text-muted-foreground font-normal">
                {" "}
                (wajib jika menolak)
              </span>
            </FieldLabel>
            <Textarea
              id="verification-reason"
              value={reason}
              maxLength={500}
              rows={4}
              placeholder="Jelaskan bagian yang perlu diperbaiki."
              onChange={(event) => {
                setReason(event.target.value);
                setError(null);
                setConfirmation(null);
              }}
            />
            <FieldDescription className="flex justify-between">
              <span>Minimal 10 dan maksimal 500 karakter.</span>
              <span className="tabular-nums">{reason.length}/500</span>
            </FieldDescription>
          </Field>

          <div className="flex flex-col gap-2 sm:flex-row">
            <Button
              className="sm:flex-1"
              disabled={pending}
              onClick={() => setConfirmation("approve")}
            >
              <Check className="size-4" aria-hidden="true" />
              Setujui pemasok
            </Button>
            <Button
              className="sm:flex-1"
              disabled={pending || reason.trim().length < 10}
              variant="destructive"
              onClick={() => setConfirmation("reject")}
            >
              <X className="size-4" aria-hidden="true" />
              Tolak pengajuan
            </Button>
          </div>

          {confirmation ? (
            <div
              className="border-l-2 pl-4"
              role="group"
              aria-label="Konfirmasi keputusan"
            >
              <p className="text-sm font-medium">
                {confirmation === "approve"
                  ? "Setujui pengajuan pemasok ini?"
                  : "Tolak pengajuan pemasok ini?"}
              </p>
              <p className="text-muted-foreground mt-1 text-xs leading-5">
                Keputusan akan disimpan ke server dan tidak dapat dibatalkan
                dari halaman ini.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  size="sm"
                  disabled={pending}
                  variant={confirmation === "reject" ? "destructive" : "default"}
                  onClick={() => void decide(confirmation)}
                >
                  {pending ? "Menyimpan..." : "Konfirmasi"}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={pending}
                  onClick={() => setConfirmation(null)}
                >
                  Batal
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}
