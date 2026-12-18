import { Inbox, MapPin, Package, Pencil, Plus } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { SupplierListingItem } from "@/modules/listing/listing-service";
import type { ListingCategory, ListingStatus } from "@/shared/schemas/listing";

import { CloseListingButton } from "./close-listing-button";

const CATEGORY_LABELS: Record<ListingCategory, string> = {
  bahan_sisa_produksi: "Bahan Sisa Produksi",
  barang_berlebih: "Barang Berlebih",
  barang_bekas_layak_pakai: "Barang Bekas Layak Pakai",
};

const STATUS_LABELS: Record<ListingStatus, string> = {
  active: "Aktif",
  out_of_stock: "Habis",
  closed: "Ditutup",
};

const STATUS_VARIANTS: Record<
  ListingStatus,
  "default" | "secondary" | "outline"
> = {
  active: "default",
  out_of_stock: "secondary",
  closed: "outline",
};

const CURRENCY_FORMATTER = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

const formatPriceLabel = (listing: SupplierListingItem) => {
  if (listing.listingType === "free" || listing.pricePerUnit === null) {
    return "Gratis";
  }

  return `${CURRENCY_FORMATTER.format(listing.pricePerUnit)} / ${listing.unit}`;
};

interface SupplierListingsViewProps {
  listings: SupplierListingItem[];
}

export const SupplierListingsView = ({
  listings,
}: SupplierListingsViewProps) => (
  <div className="space-y-6">
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="space-y-1">
        <h1 className="text-lg font-semibold tracking-tight">Postingan Saya</h1>
        <p className="text-muted-foreground text-sm">
          Kelola daftar barang yang Anda tawarkan beserta status dan sisa
          stoknya.
        </p>
      </div>

      <Link href="/supplier/listings/new" className={buttonVariants()}>
        <Plus className="size-4" aria-hidden="true" />
        Posting Barang
      </Link>
    </div>

    {listings.length === 0 ? (
      <Card>
        <CardContent className="flex flex-col items-center justify-center py-12 text-center">
          <div className="bg-muted mb-3 flex size-12 items-center justify-center rounded-full">
            <Package
              className="text-muted-foreground size-6"
              aria-hidden="true"
            />
          </div>
          <h2 className="text-base font-medium">Belum ada postingan barang</h2>
          <p className="text-muted-foreground mt-1 max-w-sm text-sm">
            Mulai tawarkan bahan sisa produksi, barang berlebih, atau barang
            bekas layak pakai Anda.
          </p>
          <Link
            href="/supplier/listings/new"
            className={buttonVariants({ className: "mt-5" })}
          >
            <Plus className="size-4" aria-hidden="true" />
            Posting Barang
          </Link>
        </CardContent>
      </Card>
    ) : (
      <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {listings.map((listing) => (
          <li key={listing.id}>
            <Card className="h-full gap-4 pt-0">
              <div className="bg-muted relative aspect-4/3 w-full overflow-hidden">
                {listing.thumbnailUrl === null ? (
                  <div className="flex size-full items-center justify-center">
                    <Package
                      className="text-muted-foreground size-8"
                      aria-hidden="true"
                    />
                  </div>
                ) : (
                  <Image
                    src={listing.thumbnailUrl}
                    alt={listing.title}
                    fill
                    unoptimized
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                    className="object-cover"
                  />
                )}
              </div>

              <CardHeader className="gap-1.5">
                <div className="flex items-start justify-between gap-2">
                  <CardTitle className="line-clamp-2 text-base">
                    {listing.title}
                  </CardTitle>
                  <Badge variant={STATUS_VARIANTS[listing.status]}>
                    {STATUS_LABELS[listing.status]}
                  </Badge>
                </div>
                <CardDescription>
                  {CATEGORY_LABELS[listing.category]}
                </CardDescription>
              </CardHeader>

              <CardContent className="mt-auto gap-2 text-sm">
                <p className="text-base font-semibold">
                  {formatPriceLabel(listing)}
                </p>

                <p className="text-muted-foreground">
                  Sisa stok:{" "}
                  <span className="text-foreground font-medium">
                    {listing.stockQuantity} {listing.unit}
                  </span>
                </p>

                <p className="text-muted-foreground flex items-center gap-1.5 text-xs">
                  <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">
                    {listing.districtName}, {listing.regencyName}
                  </span>
                </p>
              </CardContent>

              {(listing.listingType === "free" ||
                listing.status !== "closed") && (
                <CardFooter className="border-border/60 flex flex-wrap items-center justify-between gap-2 border-t">
                  {listing.listingType === "free" ? (
                    <Link
                      href={`/supplier/listings/${listing.id}/requests`}
                      className={buttonVariants({
                        variant: "outline",
                        size: "sm",
                      })}
                    >
                      <Inbox className="size-3.5" aria-hidden="true" />
                      Permintaan
                    </Link>
                  ) : null}
                  {listing.status !== "closed" ? (
                    <>
                      <Link
                        href={`/supplier/listings/${listing.id}/edit`}
                        className={buttonVariants({
                          variant: "outline",
                          size: "sm",
                        })}
                      >
                        <Pencil className="size-3.5" aria-hidden="true" />
                        Edit
                      </Link>
                      <CloseListingButton
                        listingId={listing.id}
                        listingTitle={listing.title}
                      />
                    </>
                  ) : null}
                </CardFooter>
              )}
            </Card>
          </li>
        ))}
      </ul>
    )}
  </div>
);
