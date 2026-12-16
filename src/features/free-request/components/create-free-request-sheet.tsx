"use client";

import { AlertCircle } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useId, useState } from "react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { FREE_REQUEST_EXPIRY_DAYS } from "@/features/free-request/free-request-utils";
import { cn } from "@/lib/utils";
import type { FreeRequestOutput } from "@/modules/free-request";
import { createFreeRequestAction } from "@/modules/free-request/actions";
import { createFreeRequestSchema } from "@/shared/schemas/free-request";

const MAX_NOTE_LENGTH = 300;
const MAX_QUANTITY = 1_000_000;

export interface CreateFreeRequestListingSummary {
  id: string;
  title: string;
  unit: string;
  stockQuantity: number;
}

export interface CreateFreeRequestSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  listing: CreateFreeRequestListingSummary;
  defaultQuantity?: number;
  onSuccess?: (created: FreeRequestOutput) => void;
}

interface FormFieldErrors {
  quantity?: string;
  note?: string;
}

interface ActionErrorState {
  code: string;
  message: string;
}

const getInitialQuantity = (
  defaultQuantity: number | undefined,
  stockQuantity: number,
): string => {
  const maxAllowed = Math.max(1, Math.min(stockQuantity, MAX_QUANTITY));
  const candidate =
    defaultQuantity !== undefined && Number.isInteger(defaultQuantity)
      ? defaultQuantity
      : 1;

  return String(Math.min(Math.max(1, candidate), maxAllowed));
};

export const CreateFreeRequestSheet = ({
  open,
  onOpenChange,
  listing,
  defaultQuantity,
  onSuccess,
}: CreateFreeRequestSheetProps) => {
  const router = useRouter();
  const formId = useId();
  const quantityInputId = `${formId}-quantity`;
  const noteInputId = `${formId}-note`;

  const [quantity, setQuantity] = useState(() =>
    getInitialQuantity(defaultQuantity, listing.stockQuantity),
  );
  const [note, setNote] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FormFieldErrors>({});
  const [actionError, setActionError] = useState<ActionErrorState | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const maxAllowedQuantity = Math.min(listing.stockQuantity, MAX_QUANTITY);
  const trimmedNoteLength = note.trim().length;

  const resetFormState = () => {
    setQuantity(getInitialQuantity(defaultQuantity, listing.stockQuantity));
    setNote("");
    setFieldErrors({});
    setActionError(null);
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      resetFormState();
    }

    onOpenChange(nextOpen);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (isSubmitting) {
      return;
    }

    setFieldErrors({});
    setActionError(null);

    const trimmedNote = note.trim();
    const rawPayload = {
      listingId: listing.id,
      quantity: quantity.trim(),
      note: trimmedNote.length > 0 ? trimmedNote : undefined,
    };

    const parsed = createFreeRequestSchema.safeParse(rawPayload);

    if (!parsed.success) {
      const flattened = parsed.error.flatten().fieldErrors;

      setFieldErrors({
        quantity: flattened.quantity?.[0],
        note: flattened.note?.[0],
      });

      return;
    }

    if (parsed.data.quantity > listing.stockQuantity) {
      setFieldErrors({
        quantity: `Jumlah melebihi stok tersedia (${listing.stockQuantity} ${listing.unit}).`,
      });

      return;
    }

    setIsSubmitting(true);

    let result: Awaited<ReturnType<typeof createFreeRequestAction>>;

    try {
      result = await createFreeRequestAction(rawPayload);
    } catch {
      setIsSubmitting(false);
      setActionError({
        code: "INTERNAL_ERROR",
        message:
          "Gagal mengirim permintaan barang gratis. Periksa koneksi Anda dan coba lagi.",
      });

      return;
    }

    setIsSubmitting(false);

    if (!result.ok) {
      if (result.error.fieldErrors !== undefined) {
        setFieldErrors({
          quantity: result.error.fieldErrors.quantity?.[0],
          note: result.error.fieldErrors.note?.[0],
        });
      }

      setActionError({
        code: result.error.code,
        message: result.error.message,
      });

      toast.add({
        title: "Pengajuan belum dapat diproses",
        description: result.error.message,
        type: "error",
      });

      return;
    }

    toast.add({
      title: "Permintaan barang gratis terkirim",
      description: `${listing.title} (${result.data.quantity} ${listing.unit}) menunggu persetujuan pemasok.`,
      type: "success",
    });

    onSuccess?.(result.data);
    router.refresh();
    resetFormState();
    onOpenChange(false);
  };

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <div className="flex items-center gap-2">
            <Badge variant="secondary">Gratis</Badge>
            <span className="text-muted-foreground text-xs">
              Stok tersedia: {listing.stockQuantity} {listing.unit}
            </span>
          </div>
          <SheetTitle className="pt-1 text-base font-semibold">
            Ajukan permintaan barang gratis
          </SheetTitle>
          <SheetDescription>{listing.title}</SheetDescription>
        </SheetHeader>

        <form
          id={formId}
          onSubmit={(event) => {
            void handleSubmit(event);
          }}
          className="space-y-4 px-4"
          noValidate
        >
          {actionError !== null ? (
            <Alert variant="destructive">
              <AlertCircle className="size-4" aria-hidden="true" />
              <AlertTitle>Pengajuan gagal</AlertTitle>
              <AlertDescription className="space-y-2">
                <p>{actionError.message}</p>
                {actionError.code === "PROFILE_INCOMPLETE" ? (
                  <Link
                    href="/profile"
                    className={cn(
                      buttonVariants({ variant: "outline", size: "sm" }),
                      "bg-background text-foreground",
                    )}
                  >
                    Lengkapi profil Peminta
                  </Link>
                ) : null}
                {actionError.code === "UNAUTHENTICATED" ? (
                  <Link
                    href="/login"
                    className={cn(
                      buttonVariants({ variant: "outline", size: "sm" }),
                      "bg-background text-foreground",
                    )}
                  >
                    Masuk ke akun
                  </Link>
                ) : null}
              </AlertDescription>
            </Alert>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor={quantityInputId}>
              Jumlah diminta ({listing.unit})
            </Label>
            <Input
              id={quantityInputId}
              name="quantity"
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              autoComplete="off"
              value={quantity}
              disabled={isSubmitting || maxAllowedQuantity <= 0}
              aria-invalid={fieldErrors.quantity !== undefined}
              onChange={(event) => {
                setQuantity(event.target.value);
                if (fieldErrors.quantity !== undefined) {
                  setFieldErrors((prev) => ({ ...prev, quantity: undefined }));
                }
              }}
              placeholder="1"
            />
            {fieldErrors.quantity !== undefined ? (
              <p className="text-destructive text-xs">{fieldErrors.quantity}</p>
            ) : (
              <p className="text-muted-foreground text-xs">
                Masukkan bilangan bulat antara 1 hingga {maxAllowedQuantity}{" "}
                {listing.unit}.
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor={noteInputId}>
                Catatan untuk pemasok (opsional)
              </Label>
              <span className="numeric text-muted-foreground text-xs">
                {trimmedNoteLength}/{MAX_NOTE_LENGTH}
              </span>
            </div>
            <Textarea
              id={noteInputId}
              name="note"
              rows={4}
              maxLength={MAX_NOTE_LENGTH}
              value={note}
              disabled={isSubmitting}
              aria-invalid={fieldErrors.note !== undefined}
              onChange={(event) => {
                setNote(event.target.value);
                if (fieldErrors.note !== undefined) {
                  setFieldErrors((prev) => ({ ...prev, note: undefined }));
                }
              }}
              placeholder="Jelaskan singkat kebutuhan atau rencana pengambilan barang..."
            />
            {fieldErrors.note !== undefined ? (
              <p className="text-destructive text-xs">{fieldErrors.note}</p>
            ) : (
              <p className="text-muted-foreground text-xs">
                Opsional, minimal 2 karakter dan maksimal {MAX_NOTE_LENGTH}{" "}
                karakter jika diisi.
              </p>
            )}
          </div>

          <div className="border-border bg-muted/40 rounded-lg border p-3 text-xs leading-relaxed">
            <p className="text-muted-foreground">
              Stok barang tidak berkurang saat pengajuan. Permintaan yang belum
              diputuskan akan kedaluwarsa otomatis setelah{" "}
              {FREE_REQUEST_EXPIRY_DAYS} hari.
            </p>
          </div>
        </form>

        <SheetFooter className="border-border mt-6 border-t">
          <Button
            type="submit"
            form={formId}
            disabled={isSubmitting || listing.stockQuantity <= 0}
            className="h-10"
          >
            {isSubmitting ? "Mengirim permintaan..." : "Kirim permintaan"}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={isSubmitting}
            className="h-10"
            onClick={() => {
              handleOpenChange(false);
            }}
          >
            Batal
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
};
