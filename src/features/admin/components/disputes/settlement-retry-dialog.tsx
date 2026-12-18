"use client";

import { RefreshCwIcon } from "lucide-react";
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
import { toast } from "@/components/ui/toast";
import type { ActionErrorPayload } from "@/lib/errors";
import { retryDisputeSettlementAction } from "@/modules/order/actions";
import type {
  SettlementStatusValue,
  SettlementTypeValue,
} from "@/modules/order/dispute-service";
import { retryDisputeSettlementSchema } from "@/shared/schemas/dispute";

const STALE_ERROR_CODES = new Set(["INVALID_STATE_TRANSITION", "NOT_FOUND"]);

const notifyRetryError = (error: ActionErrorPayload) => {
  toast.add({
    title: "Proses settlement gagal",
    description: error.message,
    type: "error",
  });
};

const getRetryToastTitle = (
  settlementStatus: SettlementStatusValue,
  isReconcile: boolean,
) => {
  if (settlementStatus === "succeeded") {
    return "Settlement berhasil diperbarui";
  }

  return isReconcile ? "Rekonsiliasi selesai" : "Percobaan ulang selesai";
};

const getSuccessDescription = (
  settlementStatus: SettlementStatusValue,
  executionMode: "provider" | "simulation",
) => {
  if (settlementStatus === "succeeded") {
    return executionMode === "simulation"
      ? "Settlement selesai dalam mode simulasi sandbox (bukan transaksi provider live)."
      : "Settlement berhasil dikonfirmasi oleh penyedia pembayaran.";
  }

  if (settlementStatus === "processing") {
    return "Settlement masih dalam proses di penyedia pembayaran. Periksa kembali secara berkala.";
  }

  return "Settlement masih gagal di penyedia pembayaran. Periksa kode kegagalan sebelum mencoba ulang.";
};

export const SettlementRetryDialog = ({
  disputeId,
  settlementType,
  settlementStatus,
}: {
  disputeId: string;
  settlementType: SettlementTypeValue;
  settlementStatus: SettlementStatusValue;
}) => {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const isReconcile = settlementStatus === "processing";
  const typeLabel =
    settlementType === "payout"
      ? "pencairan dana ke Pemasok"
      : "pengembalian dana ke Peminta";

  const triggerLabel = isReconcile
    ? "Rekonsiliasi status settlement"
    : "Retry settlement";
  const dialogTitle = isReconcile
    ? "Rekonsiliasi status settlement?"
    : "Jalankan ulang settlement?";
  const dialogDescription = isReconcile
    ? `Sistem akan memeriksa status terakhir ${typeLabel} ke penyedia pembayaran memakai idempotency key yang sama tanpa membuat transaksi baru.`
    : `Sistem akan menjalankan ulang ${typeLabel} memakai idempotency key yang sama tanpa mengubah keputusan Admin dan tanpa membuat settlement baru.`;
  const confirmLabel = isReconcile
    ? "Ya, periksa status"
    : "Ya, jalankan ulang";

  const handleConfirm = async () => {
    if (submitting) {
      return;
    }

    const parsed = retryDisputeSettlementSchema.safeParse({ disputeId });

    if (!parsed.success) {
      notifyRetryError({
        code: "VALIDATION_ERROR",
        message: "ID sengketa tidak valid.",
      });

      return;
    }

    setSubmitting(true);

    try {
      const result = await retryDisputeSettlementAction(parsed.data);

      if (result.ok) {
        const toastType =
          result.data.settlementStatus === "failed" ? "error" : "success";
        const toastTitle = getRetryToastTitle(
          result.data.settlementStatus,
          isReconcile,
        );

        toast.add({
          title: toastTitle,
          description: getSuccessDescription(
            result.data.settlementStatus,
            result.data.executionMode,
          ),
          type: toastType,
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

      notifyRetryError(result.error);

      if (STALE_ERROR_CODES.has(result.error.code)) {
        setOpen(false);
        router.refresh();
      }
    } catch {
      notifyRetryError({
        code: "INTERNAL_ERROR",
        message: "Tidak dapat terhubung ke server. Silakan coba lagi.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog onOpenChange={setOpen} open={open}>
      <DialogTrigger
        render={
          <Button
            disabled={submitting}
            size="sm"
            variant={isReconcile ? "outline" : "destructive"}
          />
        }
      >
        <RefreshCwIcon />
        {triggerLabel}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{dialogTitle}</DialogTitle>
          <DialogDescription>{dialogDescription}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose render={<Button type="button" variant="outline" />}>
            Batal
          </DialogClose>
          <Button
            disabled={submitting}
            onClick={() => {
              void handleConfirm();
            }}
            type="button"
            variant={isReconcile ? "default" : "destructive"}
          >
            {submitting ? "Memproses..." : confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
