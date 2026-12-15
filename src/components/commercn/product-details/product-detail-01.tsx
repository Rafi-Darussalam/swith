"use client";

import {
  BadgeCheck,
  Building2,
  ChevronLeft,
  ChevronRight,
  Gift,
  MapPin,
  Minus,
  Package,
  Plus,
  ShoppingCart,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  formatRupiah,
  formatStockNumber,
} from "@/features/explore/dummy-listings";
import type { ListingType } from "@/generated/prisma/enums";
import { cn } from "@/lib/utils";

const LOW_STOCK_THRESHOLD = 10;

export interface ProductDetailSupplier {
  businessName: string;
  businessTypeLabel: string;
  locationLabel: string;
  isVerified: boolean;
}

export interface ProductDetailOneProps {
  title: string;
  categoryLabel: string;
  categoryHref?: string;
  description: string;
  listingType: ListingType;
  pricePerUnit: number | null;
  stockQuantity: number;
  unit: string;
  locationLabel: string;
  photos: string[];
  supplier: ProductDetailSupplier;
  onPrimaryAction?: (quantity: number) => void;
  onAddToCart?: (quantity: number) => void;
  className?: string;
}

const getStockBadgeConfig = (stockQuantity: number) => {
  if (stockQuantity <= 0) {
    return {
      label: "Stok habis",
      className: "bg-destructive/10 text-destructive",
    };
  }

  if (stockQuantity <= LOW_STOCK_THRESHOLD) {
    return {
      label: "Stok terbatas",
      className: "bg-warning text-warning-foreground",
    };
  }

  return {
    label: "Tersedia",
    className: "bg-success text-success-foreground",
  };
};

export const ProductDetailOne = ({
  title,
  categoryLabel,
  categoryHref,
  description,
  listingType,
  pricePerUnit,
  stockQuantity,
  unit,
  locationLabel,
  photos,
  supplier,
  onPrimaryAction,
  onAddToCart,
  className,
}: ProductDetailOneProps) => {
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const [quantity, setQuantity] = useState(1);

  const isFree = listingType === "free" || pricePerUnit === null;
  const isOutOfStock = stockQuantity <= 0;
  const maxQuantity = Math.max(1, stockQuantity);
  const safeImageIndex =
    photos.length > 0 ? Math.min(currentImageIndex, photos.length - 1) : 0;
  const activePhoto = photos[safeImageIndex] ?? null;
  const hasMultiplePhotos = photos.length > 1;
  const stockBadge = getStockBadgeConfig(stockQuantity);
  const formattedStock = formatStockNumber(stockQuantity);
  const totalPrice = isFree ? 0 : (pricePerUnit ?? 0) * quantity;

  const handleNextImage = () => {
    if (!hasMultiplePhotos) {
      return;
    }

    setCurrentImageIndex((prev) => (prev + 1) % photos.length);
  };

  const handlePrevImage = () => {
    if (!hasMultiplePhotos) {
      return;
    }

    setCurrentImageIndex((prev) => (prev - 1 + photos.length) % photos.length);
  };

  const handleIncrementQuantity = () => {
    setQuantity((prev) => Math.min(maxQuantity, prev + 1));
  };

  const handleDecrementQuantity = () => {
    setQuantity((prev) => Math.max(1, prev - 1));
  };

  let primaryCtaLabel = "Beli sekarang";

  if (isOutOfStock) {
    primaryCtaLabel = "Stok habis";
  } else if (isFree) {
    primaryCtaLabel = "Ajukan permintaan gratis";
  }

  return (
    <section className={cn("not-prose w-full", className)}>
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:gap-10">
        {/* Galeri Foto Material */}
        <div className="flex flex-col-reverse gap-3 sm:flex-row lg:col-span-6">
          {hasMultiplePhotos ? (
            <div
              className="flex flex-row gap-2 overflow-x-auto pb-1 sm:w-20 sm:shrink-0 sm:flex-col sm:overflow-x-visible sm:pb-0"
              aria-label="Daftar foto material"
            >
              {photos.map((photo, index) => {
                const isSelected = safeImageIndex === index;

                return (
                  <button
                    key={`${photo}-${index}`}
                    type="button"
                    onClick={() => setCurrentImageIndex(index)}
                    aria-label={`Lihat foto ${index + 1} dari ${photos.length}`}
                    aria-pressed={isSelected}
                    className={cn(
                      "bg-muted focus-visible:ring-ring relative size-16 shrink-0 overflow-hidden rounded-lg border-2 transition-colors outline-none focus-visible:ring-2 sm:size-20",
                      isSelected
                        ? "border-primary"
                        : "border-border hover:border-foreground/30",
                    )}
                  >
                    <Image
                      src={photo}
                      alt={`${title} - foto ${index + 1}`}
                      fill
                      unoptimized
                      sizes="80px"
                      className="object-cover"
                    />
                  </button>
                );
              })}
            </div>
          ) : null}

          <div className="border-border bg-muted relative aspect-4/3 flex-1 overflow-hidden rounded-xl border sm:aspect-square">
            {activePhoto ? (
              <Image
                src={activePhoto}
                alt={title}
                fill
                unoptimized
                priority
                sizes="(max-width: 1023px) 100vw, 50vw"
                className="object-cover"
              />
            ) : (
              <div className="text-muted-foreground flex size-full flex-col items-center justify-center gap-2 p-6 text-center">
                <Package className="size-8" aria-hidden="true" />
                <span className="text-sm font-medium">Foto belum tersedia</span>
              </div>
            )}

            {hasMultiplePhotos ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  aria-label="Foto sebelumnya"
                  className="bg-background/85 border-border hover:bg-background absolute top-1/2 left-3 size-9 -translate-y-1/2 rounded-full backdrop-blur-sm"
                  onClick={handlePrevImage}
                >
                  <ChevronLeft className="size-4" aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  aria-label="Foto berikutnya"
                  className="bg-background/85 border-border hover:bg-background absolute top-1/2 right-3 size-9 -translate-y-1/2 rounded-full backdrop-blur-sm"
                  onClick={handleNextImage}
                >
                  <ChevronRight className="size-4" aria-hidden="true" />
                </Button>
                <span className="numeric bg-background/85 border-border text-foreground absolute right-3 bottom-3 rounded-full border px-2.5 py-0.5 text-xs font-medium backdrop-blur-sm">
                  {safeImageIndex + 1} / {photos.length}
                </span>
              </>
            ) : null}
          </div>
        </div>

        {/* Informasi & Aksi Material */}
        <div className="flex flex-col gap-6 lg:col-span-6">
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {categoryHref ? (
                <Link
                  href={categoryHref}
                  className="bg-secondary text-secondary-foreground hover:bg-accent inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors"
                >
                  {categoryLabel}
                </Link>
              ) : (
                <span className="bg-secondary text-secondary-foreground inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium">
                  {categoryLabel}
                </span>
              )}

              {isFree ? (
                <span className="bg-success text-success-foreground inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium">
                  <Gift className="size-3" aria-hidden="true" />
                  <span>Gratis</span>
                </span>
              ) : (
                <span className="border-border bg-background text-muted-foreground inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium">
                  Berbayar
                </span>
              )}
            </div>

            <h1 className="text-foreground text-2xl leading-tight font-semibold tracking-tight sm:text-3xl">
              {title}
            </h1>

            <div className="flex flex-col gap-1 pt-1">
              {isFree ? (
                <>
                  <p className="text-success-foreground text-2xl font-bold tracking-tight sm:text-3xl">
                    Gratis
                  </p>
                  <p className="text-muted-foreground text-xs sm:text-sm">
                    Material dibagikan gratis melalui alur pengajuan permintaan.
                  </p>
                </>
              ) : (
                <p className="numeric text-foreground text-2xl font-bold tracking-tight sm:text-3xl">
                  {formatRupiah(pricePerUnit ?? 0)}
                  <span className="text-muted-foreground text-sm font-normal">
                    {" "}
                    / {unit}
                  </span>
                </p>
              )}
            </div>
          </div>

          {/* Ringkasan Stok & Lokasi */}
          <div className="border-border bg-card grid grid-cols-1 gap-4 rounded-xl border p-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <span className="text-muted-foreground text-xs font-medium">
                Ketersediaan stok
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={cn(
                    "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium",
                    stockBadge.className,
                  )}
                >
                  {stockBadge.label}
                </span>
                <span className="numeric text-foreground text-sm font-semibold">
                  {formattedStock} {unit}
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-muted-foreground text-xs font-medium">
                Lokasi material
              </span>
              <p className="text-foreground flex items-center gap-1.5 text-sm font-medium">
                <MapPin
                  className="text-muted-foreground size-4 shrink-0"
                  aria-hidden="true"
                />
                <span>{locationLabel}</span>
              </p>
            </div>
          </div>

          {/* Kontrol Jumlah & Tombol Aksi */}
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-col gap-1">
                <span className="text-foreground text-sm font-medium">
                  Jumlah ({unit})
                </span>
                <span className="numeric text-muted-foreground text-xs">
                  Maksimal {formattedStock} {unit}
                </span>
              </div>

              <div className="border-border bg-background inline-flex items-center rounded-lg border">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Kurangi jumlah"
                  disabled={isOutOfStock || quantity <= 1}
                  className="size-10 rounded-r-none"
                  onClick={handleDecrementQuantity}
                >
                  <Minus className="size-4" aria-hidden="true" />
                </Button>
                <span
                  aria-live="polite"
                  className="numeric text-foreground min-w-12 px-2 text-center text-sm font-semibold"
                >
                  {quantity}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Tambah jumlah"
                  disabled={isOutOfStock || quantity >= maxQuantity}
                  className="size-10 rounded-l-none"
                  onClick={handleIncrementQuantity}
                >
                  <Plus className="size-4" aria-hidden="true" />
                </Button>
              </div>
            </div>

            {!isFree ? (
              <div className="bg-muted/60 border-border flex items-center justify-between rounded-lg border px-4 py-2.5">
                <span className="text-muted-foreground text-sm">
                  Estimasi subtotal ({quantity} {unit})
                </span>
                <span className="numeric text-foreground text-base font-semibold">
                  {formatRupiah(totalPrice)}
                </span>
              </div>
            ) : null}

            <div className="flex flex-col gap-2.5 sm:flex-row">
              <Button
                type="button"
                size="lg"
                disabled={isOutOfStock}
                className="h-11 flex-1"
                onClick={() => onPrimaryAction?.(quantity)}
              >
                {primaryCtaLabel}
              </Button>

              {!isFree ? (
                <Button
                  type="button"
                  size="lg"
                  variant="outline"
                  disabled={isOutOfStock}
                  className="h-11 sm:w-auto"
                  onClick={() => onAddToCart?.(quantity)}
                >
                  <ShoppingCart className="size-4" aria-hidden="true" />
                  <span>Keranjang</span>
                </Button>
              ) : null}
            </div>
          </div>

          <Separator />

          {/* Informasi Pemasok */}
          <div className="border-border bg-card flex flex-col gap-2.5 rounded-xl border p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-muted-foreground text-xs font-medium">
                Informasi pemasok
              </span>
              {supplier.isVerified ? (
                <span className="bg-success text-success-foreground inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium">
                  <BadgeCheck className="size-3.5" aria-hidden="true" />
                  <span>Pemasok terverifikasi</span>
                </span>
              ) : (
                <span className="bg-secondary text-secondary-foreground inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium">
                  Belum terverifikasi
                </span>
              )}
            </div>

            <p className="text-foreground text-base font-semibold">
              {supplier.businessName || "Pemasok Swith"}
            </p>

            <div className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs sm:text-sm">
              <span className="inline-flex items-center gap-1.5">
                <Building2 className="size-3.5 shrink-0" aria-hidden="true" />
                <span>{supplier.businessTypeLabel}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
                <span>{supplier.locationLabel}</span>
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Deskripsi Material */}
      <div className="border-border mt-8 border-t pt-6 sm:mt-10 sm:pt-8">
        <h2 className="text-foreground mb-3 text-lg font-semibold">
          Deskripsi material
        </h2>
        <p className="text-muted-foreground max-w-3xl text-sm leading-relaxed whitespace-pre-line sm:text-base">
          {description}
        </p>
      </div>
    </section>
  );
};
