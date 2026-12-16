"use client";

import { BadgeCheck, ExternalLink, MessageCircle } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { FreeRequestStatusBadge } from "@/features/free-request/components/free-request-status-badge";
import {
  buildWhatsappUrl,
  formatRequestDateTime,
  type FreeRequestItem,
} from "@/features/free-request/free-request-utils";
import { cn } from "@/lib/utils";

interface FreeRequestDetailSheetProps {
  request: FreeRequestItem | null;
  onOpenChange: (open: boolean) => void;
  onCancelRequest?: (request: FreeRequestItem) => void;
}

export const FreeRequestDetailSheet = ({
  request,
  onOpenChange,
  onCancelRequest,
}: FreeRequestDetailSheetProps) => {
  const whatsappUrl =
    request?.status === "approved" && request.supplierWhatsapp
      ? buildWhatsappUrl(request.supplierWhatsapp, request.listingTitle)
      : null;

  return (
    <Sheet open={request !== null} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        {request ? (
          <>
            <SheetHeader>
              <div className="flex items-center gap-2">
                <FreeRequestStatusBadge status={request.status} />
                <Badge variant="secondary">Gratis</Badge>
              </div>
              <SheetTitle className="pt-1 text-base font-semibold">
                {request.listingTitle}
              </SheetTitle>
              <SheetDescription>
                Diajukan pada {formatRequestDateTime(request.createdAt)}
              </SheetDescription>
            </SheetHeader>

            <div className="space-y-4 px-4 text-sm">
              <dl className="grid grid-cols-[120px_1fr] gap-y-2.5">
                <dt className="text-muted-foreground">Jumlah diminta</dt>
                <dd className="numeric text-foreground font-medium">
                  {request.quantity} {request.listingUnit}
                </dd>

                <dt className="text-muted-foreground">Pemasok</dt>
                <dd className="text-foreground flex flex-wrap items-center gap-1.5 font-medium">
                  <span>{request.supplierName}</span>
                  {request.supplierVerified ? (
                    <span className="text-primary inline-flex items-center gap-0.5 text-xs font-medium">
                      <BadgeCheck className="size-3.5" aria-hidden="true" />
                      Terverifikasi
                    </span>
                  ) : null}
                </dd>

                <dt className="text-muted-foreground">Lokasi pemasok</dt>
                <dd className="text-foreground">{request.supplierLocation}</dd>

                <dt className="text-muted-foreground">Batas waktu</dt>
                <dd className="text-foreground">
                  {formatRequestDateTime(request.expiresAt)}
                </dd>

                {request.decidedAt && request.status !== "expired" ? (
                  <>
                    <dt className="text-muted-foreground">Diputuskan</dt>
                    <dd className="text-foreground">
                      {formatRequestDateTime(request.decidedAt)}
                    </dd>
                  </>
                ) : null}

                {request.cancelledAt ? (
                  <>
                    <dt className="text-muted-foreground">Dibatalkan</dt>
                    <dd className="text-foreground">
                      {formatRequestDateTime(request.cancelledAt)}
                    </dd>
                  </>
                ) : null}
              </dl>

              {request.note ? (
                <>
                  <Separator />
                  <div className="space-y-1">
                    <p className="text-muted-foreground text-xs font-medium">
                      Catatan pengajuan
                    </p>
                    <p className="text-foreground leading-relaxed whitespace-pre-wrap">
                      {request.note}
                    </p>
                  </div>
                </>
              ) : null}

              {request.status === "rejected" && request.rejectionReason ? (
                <div className="border-destructive/20 bg-destructive/5 space-y-1 rounded-lg border p-3">
                  <p className="text-destructive text-xs font-medium">
                    Alasan penolakan pemasok
                  </p>
                  <p className="text-foreground leading-relaxed whitespace-pre-wrap">
                    {request.rejectionReason}
                  </p>
                </div>
              ) : null}

              {whatsappUrl ? (
                <div className="border-primary/20 bg-primary/5 space-y-1.5 rounded-lg border p-3">
                  <p className="text-primary text-xs font-medium">
                    Kontak pemasok terbuka
                  </p>
                  <p className="text-muted-foreground text-xs leading-relaxed">
                    Pengambilan barang diatur langsung dengan pemasok melalui
                    WhatsApp di luar platform.
                  </p>
                </div>
              ) : null}
            </div>

            <SheetFooter className="border-border mt-6 border-t">
              {whatsappUrl ? (
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cn(buttonVariants({ variant: "default" }), "h-10")}
                >
                  <MessageCircle className="size-4" aria-hidden="true" />
                  Hubungi via WhatsApp
                  <ExternalLink className="size-3.5" aria-hidden="true" />
                </a>
              ) : null}

              {request.status === "pending" ? (
                <div className="flex flex-col gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={onCancelRequest === undefined}
                    title={
                      onCancelRequest === undefined
                        ? "Pembatalan permintaan segera tersedia"
                        : undefined
                    }
                    className="border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive h-10"
                    onClick={() => {
                      onCancelRequest?.(request);
                      onOpenChange(false);
                    }}
                  >
                    Batalkan permintaan
                  </Button>
                  {onCancelRequest === undefined ? (
                    <p className="text-muted-foreground text-center text-xs">
                      Fitur pembatalan permintaan akan tersedia pada tahap
                      berikutnya.
                    </p>
                  ) : null}
                </div>
              ) : null}
            </SheetFooter>
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
};
