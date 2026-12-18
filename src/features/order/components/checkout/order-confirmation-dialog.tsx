"use client";

import {
  AlertCircle,
  AlertTriangle,
  BadgeCheck,
  Building2,
  Loader2,
  MapPin,
  RotateCcw,
} from "lucide-react";
import Link from "next/link";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import {
  BUSINESS_TYPE_LABELS,
  type ExploreListingDetail,
  formatLocationLabel,
} from "@/features/listing/listing-detail-utils";
import { formatOrderRupiah } from "@/features/order/utils/order-ui-utils";

export interface OrderCreateErrorState {
  code: string;
  message: string;
  updatedUnitPrice?: number;
  isNetworkError?: boolean;
}

interface OrderConfirmationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  listing: ExploreListingDetail;
  quantity: number;
  confirmedUnitPrice: number;
  isSubmitting: boolean;
  errorState: OrderCreateErrorState | null;
  onConfirm: () => void;
  onRefreshListing?: () => void;
}

export const OrderConfirmationDialog = ({
  open,
  onOpenChange,
  listing,
  quantity,
  confirmedUnitPrice,
  isSubmitting,
  errorState,
  onConfirm,
  onRefreshListing,
}: OrderConfirmationDialogProps) => {
  const estimatedTotal = confirmedUnitPrice * quantity;
  const supplierLocation = formatLocationLabel(
    listing.supplier.districtName,
    listing.supplier.regencyName,
  );

  const isPriceChanged = errorState?.code === "PRICE_CHANGED";
  const isProfileIncomplete = errorState?.code === "PROFILE_INCOMPLETE";
  const isQuotaExceeded = errorState?.code === "QUOTA_EXCEEDED";
  const isStockInsufficient = errorState?.code === "STOCK_INSUFFICIENT";
  const isUnauthorized = errorState?.code === "UNAUTHENTICATED";
  const isNetworkError = errorState?.isNetworkError === true;

  return (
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
          <DialogTitle>Konfirmasi Pesanan</DialogTitle>
          <DialogDescription>
            Periksa rincian barang, harga, dan pemasok sebelum pesanan dibuat.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="border-border bg-muted/40 space-y-3 rounded-lg border p-4">
            <div className="space-y-1">
              <p className="text-muted-foreground text-xs font-medium">
                Nama barang
              </p>
              <p className="text-foreground font-semibold">{listing.title}</p>
            </div>

            <Separator />

            <div className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <p className="text-muted-foreground text-xs">
                  Harga per satuan
                </p>
                <p className="numeric font-medium">
                  {formatOrderRupiah(confirmedUnitPrice)} / {listing.unit}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground text-xs">Jumlah barang</p>
                <p className="numeric font-medium">
                  {quantity} {listing.unit}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground text-xs">Stok tersedia</p>
                <p className="numeric font-medium">
                  {listing.stockQuantity} {listing.unit}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground text-xs">
                  Estimasi total bayar
                </p>
                <p className="numeric text-foreground text-base font-bold">
                  {formatOrderRupiah(estimatedTotal)}
                </p>
              </div>
            </div>

            <Separator />

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-muted-foreground text-xs font-medium">
                  Informasi pemasok
                </p>
                {listing.supplier.isVerified ? (
                  <span className="bg-success text-success-foreground inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium">
                    <BadgeCheck className="size-3" aria-hidden="true" />
                    Terverifikasi
                  </span>
                ) : null}
              </div>
              <p className="text-foreground font-medium">
                {listing.supplier.businessName || "Pemasok terdaftar"}
              </p>
              <div className="text-muted-foreground flex flex-wrap gap-x-3 gap-y-1 text-xs">
                <span className="inline-flex items-center gap-1">
                  <Building2 className="size-3.5" aria-hidden="true" />
                  {BUSINESS_TYPE_LABELS[listing.supplier.businessType]}
                </span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="size-3.5" aria-hidden="true" />
                  {supplierLocation}
                </span>
              </div>
            </div>
          </div>

          <p className="text-muted-foreground text-xs leading-relaxed">
            Total pembayaran final diverifikasi oleh server saat pesanan dibuat.
            Anda memiliki waktu 60 menit untuk menyelesaikan pembayaran melalui
            checkout Xendit.
          </p>

          {errorState !== null ? (
            <Alert variant={isPriceChanged ? "default" : "destructive"}>
              {isPriceChanged ? (
                <AlertTriangle className="size-4" aria-hidden="true" />
              ) : (
                <AlertCircle className="size-4" aria-hidden="true" />
              )}
              <AlertTitle>
                {isPriceChanged
                  ? "Harga barang telah diperbarui"
                  : "Pesanan belum dapat dibuat"}
              </AlertTitle>
              <AlertDescription className="mt-1 space-y-3">
                <p>{errorState.message}</p>

                {isPriceChanged && errorState.updatedUnitPrice !== undefined ? (
                  <p className="numeric font-medium">
                    Harga terbaru:{" "}
                    {formatOrderRupiah(errorState.updatedUnitPrice)} /{" "}
                    {listing.unit}. Klik{" "}
                    <span className="font-semibold">Konfirmasi Pesanan</span>{" "}
                    jika Anda menyetujui harga terbaru.
                  </p>
                ) : null}

                {isProfileIncomplete ? (
                  <div>
                    <Link
                      href="/profile"
                      className={buttonVariants({
                        size: "sm",
                        variant: "outline",
                      })}
                    >
                      Lengkapi Profil Sekarang
                    </Link>
                  </div>
                ) : null}

                {isQuotaExceeded ? (
                  <div>
                    <Link
                      href="/orders"
                      className={buttonVariants({
                        size: "sm",
                        variant: "outline",
                      })}
                    >
                      Lihat Pesanan Aktif
                    </Link>
                  </div>
                ) : null}

                {isStockInsufficient && onRefreshListing !== undefined ? (
                  <div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={onRefreshListing}
                    >
                      <RotateCcw className="size-3.5" aria-hidden="true" />
                      Periksa Stok Terbaru
                    </Button>
                  </div>
                ) : null}

                {isUnauthorized ? (
                  <div>
                    <Link
                      href={`/login?callbackUrl=${encodeURIComponent(`/listings/${listing.id}`)}`}
                      className={buttonVariants({
                        size: "sm",
                        variant: "outline",
                      })}
                    >
                      Login Sekarang
                    </Link>
                  </div>
                ) : null}

                {isNetworkError ? (
                  <div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={isSubmitting}
                      onClick={onConfirm}
                    >
                      <RotateCcw className="size-3.5" aria-hidden="true" />
                      Coba Lagi
                    </Button>
                  </div>
                ) : null}
              </AlertDescription>
            </Alert>
          ) : null}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={isSubmitting}
            onClick={() => onOpenChange(false)}
          >
            Kembali
          </Button>
          <Button
            type="button"
            disabled={isSubmitting || isProfileIncomplete || isUnauthorized}
            onClick={onConfirm}
          >
            {isSubmitting ? (
              <>
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                <span>Membuat pesanan...</span>
              </>
            ) : isPriceChanged ? (
              "Setujui Harga & Konfirmasi Pesanan"
            ) : (
              "Konfirmasi Pesanan"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
