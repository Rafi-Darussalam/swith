"use client";

import { CheckCircle2Icon, RotateCcwIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import type { ActionErrorPayload } from "@/lib/errors";
import { decideOrderDisputeAction } from "@/modules/order/actions";
import type { SettlementStatusValue } from "@/modules/order/dispute-service";
import {
  DISPUTE_DECISION_NOTE_MAX_LENGTH,
  decideOrderDisputeSchema,
} from "@/shared/schemas/dispute";
import type { DisputeDecisionType } from "@/shared/schemas/dispute";

const STALE_ERROR_CODES = new Set([
  "ALREADY_DECIDED",
  "NOT_FOUND",
  "INVALID_STATE_TRANSITION",
]);

const DECISION_COPY: Record<
  DisputeDecisionType,
  {
    triggerLabel: string;
    dialogTitle: string;
    dialogDescription: string;
    confirmLabel: string;
    successTitle: string;
  }
> = {
  release_to_supplier: {
    triggerLabel: "Lepas dana ke Pemasok",
    dialogTitle: "Lepas dana ke Pemasok?",
    dialogDescription:
      "Dana escrow akan dicairkan ke Pemasok. Keputusan bersifat satu kali dan tidak dapat diubah.",
    confirmLabel: "Ya, lepas ke Pemasok",
    successTitle: "Keputusan lepas dana dicatat",
  },
  refund_to_requester: {
    triggerLabel: "Kembalikan dana ke Peminta",
    dialogTitle: "Kembalikan dana ke Peminta?",
    dialogDescription:
      "Dana escrow akan dikembalikan ke Peminta dan stok barang tidak dikembalikan secara otomatis. Keputusan bersifat satu kali dan tidak dapat diubah.",
    confirmLabel: "Ya, kembalikan ke Peminta",
    successTitle: "Keputusan refund dicatat",
  },
};

const getDecisionStatusInfo = (
  settlementStatus: SettlementStatusValue,
  executionMode: "provider" | "simulation",
) => {
  if (settlementStatus === "succeeded") {
    return executionMode === "simulation"
      ? "Settlement selesai dalam mode simulasi sandbox (bukan transaksi provider live)."
      : "Penyelesaian dana berhasil dikonfirmasi penyedia pembayaran.";
  }

  if (
    settlementStatus === "failed" ||
    settlementStatus === "rejected" ||
    settlementStatus === "reversed" ||
    settlementStatus === "manual_review"
  ) {
    return "Keputusan tercatat, tetapi settlement gagal atau memerlukan tindak lanjut. Gunakan tombol retry pada panel settlement.";
  }

  return "Keputusan tercatat dan settlement sedang diproses penyedia pembayaran.";
};

const notifyError = (error: ActionErrorPayload) => {
  toast.add({
    title: "Keputusan gagal disimpan",
    description: error.message,
    type: "error",
  });
};

const SingleDecisionDialog = ({
  disputeId,
  decision,
  disabled,
  onPendingChange,
}: {
  disputeId: string;
  decision: DisputeDecisionType;
  disabled: boolean;
  onPendingChange: (value: DisputeDecisionType | null) => void;
}) => {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const copy = DECISION_COPY[decision];
  const trimmedLength = note.trim().length;

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (submitting || disabled) {
      return;
    }

    const parsed = decideOrderDisputeSchema.safeParse({
      disputeId,
      decision,
      decisionNote: trimmedLength > 0 ? note : undefined,
    });

    if (!parsed.success) {
      setError(parsed.error.issues.at(0)?.message ?? "Catatan tidak valid");

      return;
    }

    setError(null);
    setSubmitting(true);
    onPendingChange(decision);

    try {
      const result = await decideOrderDisputeAction(parsed.data);

      if (result.ok) {
        const statusInfo = getDecisionStatusInfo(
          result.data.settlementStatus,
          result.data.executionMode,
        );

        toast.add({
          title: copy.successTitle,
          description: statusInfo,
          type: result.data.settlementStatus === "failed" ? "error" : "success",
        });
        setOpen(false);
        router.refresh();

        return;
      }

      if (result.error.code === "UNAUTHENTICATED") {
        router.replace(
          `/login?callbackUrl=${encodeURIComponent(`/admin/disputes/${disputeId}`)}`,
        );

        return;
      }

      notifyError(result.error);

      if (STALE_ERROR_CODES.has(result.error.code)) {
        setOpen(false);
        router.refresh();
      }
    } catch {
      notifyError({
        code: "INTERNAL_ERROR",
        message: "Tidak dapat terhubung ke server. Silakan coba lagi.",
      });
    } finally {
      setSubmitting(false);
      onPendingChange(null);
    }
  };

  const isRefund = decision === "refund_to_requester";

  return (
    <Dialog onOpenChange={setOpen} open={open}>
      <DialogTrigger
        render={
          <Button
            disabled={disabled}
            variant={isRefund ? "destructive" : "default"}
          />
        }
      >
        {isRefund ? <RotateCcwIcon /> : <CheckCircle2Icon />}
        {copy.triggerLabel}
      </DialogTrigger>
      <DialogContent>
        <form className="grid gap-4" noValidate onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>{copy.dialogTitle}</DialogTitle>
            <DialogDescription>{copy.dialogDescription}</DialogDescription>
          </DialogHeader>
          <Field data-invalid={error !== null}>
            <FieldLabel htmlFor={`decision-note-${decision}`}>
              Catatan keputusan (opsional)
            </FieldLabel>
            <Textarea
              aria-invalid={error !== null}
              id={`decision-note-${decision}`}
              maxLength={DISPUTE_DECISION_NOTE_MAX_LENGTH}
              onChange={(event) => {
                setNote(event.target.value);
              }}
              rows={4}
              value={note}
            />
            <FieldDescription className="tabular-nums">
              {trimmedLength}/{DISPUTE_DECISION_NOTE_MAX_LENGTH} karakter.
            </FieldDescription>
            {error !== null && <FieldError>{error}</FieldError>}
          </Field>
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" />}>
              Batal
            </DialogClose>
            <Button
              disabled={submitting}
              type="submit"
              variant={isRefund ? "destructive" : "default"}
            >
              {submitting ? "Memproses..." : copy.confirmLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export const DisputeDecisionDialog = ({ disputeId }: { disputeId: string }) => {
  const [pending, setPending] = useState<DisputeDecisionType | null>(null);

  return (
    <div className="flex flex-wrap gap-2">
      <SingleDecisionDialog
        decision="refund_to_requester"
        disabled={pending !== null}
        disputeId={disputeId}
        onPendingChange={setPending}
      />
      <SingleDecisionDialog
        decision="release_to_supplier"
        disabled={pending !== null}
        disputeId={disputeId}
        onPendingChange={setPending}
      />
    </div>
  );
};
