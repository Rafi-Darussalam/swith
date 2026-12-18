import { Package, Plus } from "lucide-react";
import Link from "next/link";

import { ListingCard } from "@/components/shared/listing-card";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
            <ListingCard
              id={listing.id}
              href={`/supplier/listings/${listing.id}/edit`}
              name={listing.title}
              category={CATEGORY_LABELS[listing.category]}
              listingType={listing.listingType}
              pricePerUnit={listing.pricePerUnit ?? undefined}
              unit={listing.unit}
              stock={listing.stockQuantity}
              city={listing.regencyName}
              district={listing.districtName}
              imageUrl={listing.thumbnailUrl}
              statusBadge={{
                label: STATUS_LABELS[listing.status],
                variant: STATUS_VARIANTS[listing.status],
              }}
              showDetailAction={false}
              actions={
                listing.status !== "closed" ? (
                  <div className="flex shrink-0 items-center gap-2">
                    <Link
                      href={`/supplier/listings/${listing.id}/edit`}
                      className={buttonVariants({
                        variant: "outline",
                        size: "sm",
                      })}
                    >
                      Edit
                    </Link>
                    <CloseListingButton
                      listingId={listing.id}
                      listingTitle={listing.title}
                    />
                  </div>
                ) : null
              }
            />
          </li>
        ))}
      </ul>
    )}
  </div>
);
