"use client";

import { BadgeCheck, MessageCircle, Package } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { FreeRequestStatusBadge } from "@/features/free-request/components/free-request-status-badge";
import {
  buildWhatsappUrl,
  formatRequestDate,
  type FreeRequestItem,
} from "@/features/free-request/free-request-utils";
import { cn } from "@/lib/utils";

interface FreeRequestCardProps {
  request: FreeRequestItem;
  onViewDetail: (request: FreeRequestItem) => void;
  onCancel?: (request: FreeRequestItem) => void;
}

const getStatusHelperText = (request: FreeRequestItem): string | null => {
  if (request.status === "pending") {
    return "Menunggu persetujuan pemasok · Stok belum dikurangi";
  }

  if (request.status === "cancelled") {
    return "Dibatalkan oleh Anda · Jeda 10 menit sebelum mengajukan ulang barang ini";
  }

  if (request.status === "cancelled_by_supplier") {
    return "Persetujuan dibatalkan pemasok · Kontak ditutup dan stok dikembalikan";
  }

  if (request.status === "expired") {
    return "Melewati batas 14 hari tanpa keputusan pemasok";
  }

  return null;
};

export const FreeRequestCard = ({
  request,
  onViewDetail,
  onCancel,
}: FreeRequestCardProps) => {
  const whatsappUrl =
    request.status === "approved" && request.supplierWhatsapp
      ? buildWhatsappUrl(request.supplierWhatsapp, request.listingTitle)
      : null;

  const helperText = getStatusHelperText(request);

  return (
    <article className="border-border bg-card overflow-hidden rounded-xl border">
      <div className="border-border flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3 sm:px-5">
        <p className="text-muted-foreground text-xs sm:text-sm">
          <span>Diajukan {formatRequestDate(request.createdAt)}</span>
          {request.status === "pending" ? (
            <span>
              {" "}
              · Berlaku hingga {formatRequestDate(request.expiresAt)}
            </span>
          ) : null}
        </p>
        <FreeRequestStatusBadge status={request.status} />
      </div>

      <div className="flex gap-3.5 p-4 sm:gap-4 sm:p-5">
        <div className="border-border bg-muted/40 relative flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border sm:size-20">
          {request.thumbnailUrl ? (
            <Image
              src={request.thumbnailUrl}
              alt={request.listingTitle}
              fill
              sizes="(min-width: 640px) 80px, 64px"
              className="object-cover"
            />
          ) : (
            <Package
              className="text-muted-foreground size-6"
              aria-hidden="true"
            />
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-1.5">
          <h2 className="text-foreground text-base leading-snug font-semibold">
            {request.listingTitle}
          </h2>

          <div className="text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-1 text-xs sm:text-sm">
            <span>{request.supplierName}</span>
            {request.supplierVerified ? (
              <span className="text-primary inline-flex items-center gap-0.5 text-xs font-medium">
                <BadgeCheck className="size-3.5" aria-hidden="true" />
                Terverifikasi
              </span>
            ) : null}
            <span aria-hidden="true">·</span>
            <span>{request.supplierLocation}</span>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <span className="numeric text-foreground text-sm font-semibold">
              {request.quantity} {request.listingUnit}
            </span>
            <Badge variant="secondary">Gratis</Badge>
          </div>

          {request.note ? (
            <p className="text-muted-foreground pt-0.5 text-xs leading-relaxed sm:text-sm">
              <span className="text-foreground font-medium">Catatan:</span>{" "}
              {request.note}
            </p>
          ) : null}
        </div>
      </div>

      {whatsappUrl ? (
        <div className="border-border bg-primary/[0.04] flex flex-col gap-3 border-t px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="flex items-start gap-2.5">
            <span className="bg-primary/10 text-primary mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full">
              <MessageCircle className="size-4" aria-hidden="true" />
            </span>
            <div className="space-y-0.5">
              <p className="text-foreground text-sm font-medium">
                Kontak pemasok terbuka
              </p>
              <p className="text-muted-foreground text-xs">
                Pengambilan diatur langsung dengan pemasok di luar platform.
              </p>
            </div>
          </div>

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
            <Button
              type="button"
              variant="outline"
              className="h-10 sm:h-9"
              onClick={() => {
                onViewDetail(request);
              }}
            >
              Lihat detail
            </Button>
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(
                buttonVariants({ variant: "default" }),
                "h-10 sm:h-9",
              )}
            >
              <MessageCircle className="size-4" aria-hidden="true" />
              Hubungi via WhatsApp
            </a>
          </div>
        </div>
      ) : null}

      {request.status === "rejected" ? (
        <div className="px-4 pb-4 sm:px-5 sm:pb-5">
          <div className="border-destructive/20 bg-destructive/5 flex flex-col gap-3 rounded-lg border px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-foreground text-xs leading-relaxed sm:text-sm">
              <span className="text-destructive font-medium">
                Alasan penolakan:
              </span>{" "}
              {request.rejectionReason ??
                "Permintaan tidak dapat dipenuhi pemasok."}
            </p>
            <Link
              href={`/listings/${request.listingId}`}
              className={cn(
                buttonVariants({ variant: "outline", size: "sm" }),
                "shrink-0 bg-background",
              )}
            >
              Lihat barang
            </Link>
          </div>
        </div>
      ) : null}

      {helperText ? (
        <div className="border-border flex flex-col gap-3 border-t px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <p className="text-muted-foreground text-xs sm:text-sm">
            {helperText}
          </p>
          <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
            <Button
              type="button"
              variant="outline"
              className="h-10 sm:h-9"
              onClick={() => {
                onViewDetail(request);
              }}
            >
              Lihat detail
            </Button>
            {request.status === "pending" ? (
              <Button
                type="button"
                variant="outline"
                disabled={onCancel === undefined}
                title={
                  onCancel === undefined
                    ? "Pembatalan permintaan segera tersedia"
                    : undefined
                }
                className="border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive h-10 sm:h-9"
                onClick={() => {
                  onCancel?.(request);
                }}
              >
                Batalkan permintaan
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}
    </article>
  );
};
