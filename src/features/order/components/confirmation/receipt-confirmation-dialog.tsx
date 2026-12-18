"use client";

import { AlertTriangle, Loader2 } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";

interface ReceiptConfirmationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orderCode: string;
  listingTitle: string;
  quantity: number;
  listingUnit: string;
  isSubmitting: boolean;
  onConfirm: () => void;
}

export const ReceiptConfirmationDialog = ({
  open,
  onOpenChange,
  orderCode,
  listingTitle,
  quantity,
  listingUnit,
  isSubmitting,
  onConfirm,
}: ReceiptConfirmationDialogProps) => (
  <Dialog
    open={open}
    onOpenChange={(nextOpen) => {
      if (!isSubmitting) {
        onOpenChange(nextOpen);
      }
    }}
  >
    <DialogContent showCloseButton={!isSubmitting}>
      <DialogHeader>
        <DialogTitle>Konfirmasi Penerimaan Barang</DialogTitle>
        <DialogDescription>
          Pastikan seluruh barang yang dipesan telah Anda terima dengan kondisi
          yang sesuai sebelum melepas dana escrow.
        </DialogDescription>
      </DialogHeader>

      <div className="space-y-4">
        <div className="border-border bg-muted/40 space-y-2.5 rounded-lg border p-4 text-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground text-xs">Nomor pesanan</span>
            <span className="font-mono text-xs font-semibold">{orderCode}</span>
          </div>
          <Separator />
          <div className="flex items-start justify-between gap-2">
            <span className="text-muted-foreground text-xs">Nama barang</span>
            <span className="text-right font-medium">{listingTitle}</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground text-xs">Kuantitas</span>
            <span className="numeric font-medium">
              {quantity} {listingUnit}
            </span>
          </div>
        </div>

        <Alert>
          <AlertTriangle className="size-4" aria-hidden="true" />
          <AlertTitle>Perhatian pelepasan dana</AlertTitle>
          <AlertDescription>
            Mengonfirmasi penerimaan akan memulai proses pelepasan dana escrow
            kepada pemasok. Tindakan ini tidak dapat dibatalkan setelah proses
            payout dijalankan.
          </AlertDescription>
        </Alert>
      </div>

      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          disabled={isSubmitting}
          onClick={() => onOpenChange(false)}
        >
          Batalkan
        </Button>
        <Button type="button" disabled={isSubmitting} onClick={onConfirm}>
          {isSubmitting ? (
            <>
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              <span>Memproses konfirmasi...</span>
            </>
          ) : (
            "Ya, Barang Sudah Diterima"
          )}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
);
