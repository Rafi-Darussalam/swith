"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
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
import type { OrderCardItem } from "@/features/order/utils/order-ui-utils";

const MIN_LENGTH = 10;
const MAX_LENGTH = 500;

interface OrderDisputeSheetProps {
  order: OrderCardItem | null;
  onOpenChange: (open: boolean) => void;
  onSubmitDispute: (order: OrderCardItem, reason: string) => void;
}

export const OrderDisputeSheet = ({
  order,
  onOpenChange,
  onSubmitDispute,
}: OrderDisputeSheetProps) => {
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  const closeSheet = (open: boolean) => {
    if (!open) {
      setReason("");
      setError(null);
    }

    onOpenChange(open);
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (order === null) {
      return;
    }

    const trimmed = reason.trim();

    if (trimmed.length < MIN_LENGTH) {
      setError(`Alasan minimal ${MIN_LENGTH} karakter.`);

      return;
    }

    onSubmitDispute(order, trimmed);
    setReason("");
    setError(null);
  };

  return (
    <Sheet open={order !== null} onOpenChange={closeSheet}>
      <SheetContent side="right" className="w-full sm:max-w-md">
        <SheetHeader className="border-border border-b pb-4">
          <SheetTitle>Laporkan masalah</SheetTitle>
          <SheetDescription>
            {order ? `${order.orderCode} · ${order.listingTitle}` : ""}
          </SheetDescription>
        </SheetHeader>

        <form
          onSubmit={handleSubmit}
          className="flex flex-1 flex-col justify-between gap-6 px-4 pt-2"
        >
          <div className="space-y-3">
            <p className="bg-muted text-muted-foreground rounded-lg p-3 text-xs leading-relaxed">
              Dana akan ditahan sementara dan konfirmasi otomatis dihentikan
              hingga Admin menetapkan keputusan final.
            </p>

            <div className="space-y-2">
              <Label htmlFor="order-dispute-reason">Alasan laporan</Label>
              <Textarea
                id="order-dispute-reason"
                rows={5}
                value={reason}
                maxLength={MAX_LENGTH}
                aria-invalid={error !== null}
                placeholder="Jelaskan ketidaksesuaian barang dengan deskripsi postingan..."
                onChange={(event) => {
                  setReason(event.target.value);
                  setError(null);
                }}
              />
              <div className="flex items-center justify-between text-xs">
                <span
                  className={
                    error ? "text-destructive" : "text-muted-foreground"
                  }
                >
                  {error ?? `Minimal ${MIN_LENGTH} karakter, tanpa perlu foto.`}
                </span>
                <span className="numeric text-muted-foreground">
                  {reason.trim().length}/{MAX_LENGTH}
                </span>
              </div>
            </div>
          </div>

          <SheetFooter className="border-border -mx-4 border-t px-4">
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                onClick={() => {
                  closeSheet(false);
                }}
              >
                Batal
              </Button>
              <Button type="submit" variant="destructive" className="flex-1">
                Kirim laporan
              </Button>
            </div>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
};
