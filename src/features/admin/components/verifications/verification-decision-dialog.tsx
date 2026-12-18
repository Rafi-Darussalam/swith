"use client";

import { CheckIcon, XIcon } from "lucide-react";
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
import { decideSupplierVerificationAction } from "@/modules/profile/actions";
import {
  REJECTION_REASON_MAX_LENGTH,
  decideSupplierVerificationSchema,
} from "@/shared/schemas/profile";

type Decision = "approve" | "reject";

const STALE_ERROR_CODES = new Set(["ALREADY_DECIDED", "NOT_FOUND"]);

const notifyActionError = (error: ActionErrorPayload) => {
  toast.add({
    title: "Keputusan gagal disimpan",
    description: error.message,
    type: "error",
  });
};

const useDecision = (submissionId: string) => {
  const router = useRouter();
  const [pending, setPending] = useState<Decision | null>(null);

  const submit = async (decision: Decision, reason?: string) => {
    if (pending !== null) {
      return false;
    }

    setPending(decision);

    try {
      const result = await decideSupplierVerificationAction({
        submissionId,
        decision,
        reason,
      });

      if (result.ok) {
        toast.add({
          title:
            decision === "approve"
              ? "Pengajuan disetujui"
              : "Pengajuan ditolak",
          description:
            decision === "approve"
              ? "Pemasok kini terverifikasi dan dapat memposting barang."
              : "Alasan penolakan sudah dapat dilihat oleh Pemasok.",
          type: "success",
        });
        router.push("/admin/verifications");

        return true;
      }

      if (result.error.code === "UNAUTHENTICATED") {
        router.replace(
          `/login?callbackUrl=${encodeURIComponent(`/admin/verifications/${submissionId}`)}`,
        );

        return false;
      }

      notifyActionError(result.error);

      if (STALE_ERROR_CODES.has(result.error.code)) {
        router.refresh();
      }

      return false;
    } catch {
      notifyActionError({
        code: "INTERNAL_ERROR",
        message: "Tidak dapat terhubung ke server. Silakan coba lagi.",
      });

      return false;
    } finally {
      setPending(null);
    }
  };

  return { pending, submit };
};

const ApproveDialog = ({
  businessName,
  pending,
  onConfirm,
}: {
  businessName: string;
  pending: Decision | null;
  onConfirm: () => Promise<boolean>;
}) => (
  <Dialog>
    <DialogTrigger render={<Button disabled={pending !== null} />}>
      <CheckIcon />
      Setujui
    </DialogTrigger>
    <DialogContent>
      <DialogHeader>
        <DialogTitle>Setujui pengajuan?</DialogTitle>
        <DialogDescription>
          {businessName} akan menjadi Pemasok terverifikasi dan dapat memposting
          barang. Keputusan ini tidak dapat diubah.
        </DialogDescription>
      </DialogHeader>
      <DialogFooter>
        <DialogClose render={<Button variant="outline" />}>Batal</DialogClose>
        <Button disabled={pending !== null} onClick={onConfirm}>
          {pending === "approve" ? "Menyimpan..." : "Ya, setujui"}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
);

const RejectDialog = ({
  pending,
  onConfirm,
}: {
  pending: Decision | null;
  onConfirm: (reason: string) => Promise<boolean>;
}) => {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const length = reason.trim().length;

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const parsed = decideSupplierVerificationSchema.safeParse({
      submissionId: "00000000-0000-4000-8000-000000000000",
      decision: "reject",
      reason,
    });

    if (!parsed.success) {
      setError(parsed.error.issues.at(0)?.message ?? "Alasan tidak valid");

      return;
    }

    setError(null);

    const succeeded = await onConfirm(reason.trim());

    if (succeeded) {
      setOpen(false);
    }
  };

  return (
    <Dialog onOpenChange={setOpen} open={open}>
      <DialogTrigger
        render={<Button disabled={pending !== null} variant="destructive" />}
      >
        <XIcon />
        Tolak
      </DialogTrigger>
      <DialogContent>
        <form className="grid gap-4" noValidate onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>Tolak pengajuan</DialogTitle>
            <DialogDescription>
              Alasan akan ditampilkan kepada Pemasok agar dapat memperbaiki
              pengajuannya.
            </DialogDescription>
          </DialogHeader>
          <Field data-invalid={error !== null}>
            <FieldLabel htmlFor="rejection-reason">Alasan penolakan</FieldLabel>
            <Textarea
              aria-invalid={error !== null}
              id="rejection-reason"
              maxLength={REJECTION_REASON_MAX_LENGTH}
              onChange={(event) => {
                setReason(event.target.value);
              }}
              rows={5}
              value={reason}
            />
            <FieldDescription className="tabular-nums">
              {length}/{REJECTION_REASON_MAX_LENGTH} karakter, minimal 10.
            </FieldDescription>
            {error !== null && <FieldError>{error}</FieldError>}
          </Field>
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" />}>
              Batal
            </DialogClose>
            <Button
              disabled={pending !== null}
              type="submit"
              variant="destructive"
            >
              {pending === "reject" ? "Menyimpan..." : "Tolak pengajuan"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export const VerificationDecisionDialog = ({
  submissionId,
  businessName,
}: {
  submissionId: string;
  businessName: string;
}) => {
  const { pending, submit } = useDecision(submissionId);

  return (
    <div className="flex flex-wrap gap-2">
      <RejectDialog
        onConfirm={async (reason) => await submit("reject", reason)}
        pending={pending}
      />
      <ApproveDialog
        businessName={businessName}
        onConfirm={async () => await submit("approve")}
        pending={pending}
      />
    </div>
  );
};
