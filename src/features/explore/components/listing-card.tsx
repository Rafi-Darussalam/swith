"use client";

import { BadgeCheck, Gift, MapPin } from "lucide-react";

import { ProductCardTwo } from "@/components/commercn/product-cards/product-card-02";
import { toast } from "@/components/ui/toast";
import {
  CATEGORY_LABELS,
  type ExploreListingItem,
  formatRupiah,
  formatStockNumber,
} from "@/features/explore/dummy-listings";

interface ListingCardProps {
  listing: ExploreListingItem;
  onNavigate?: () => void;
}

export const ListingCard = ({ listing, onNavigate }: ListingCardProps) => {
  const categoryLabel = CATEGORY_LABELS[listing.category];
  const formattedStock = formatStockNumber(listing.stockQuantity);
  const isFree =
    listing.listingType === "free" || listing.pricePerUnit === null;
  const locationLabel = listing.location.districtName
    ? `${listing.location.districtName}, ${listing.location.regencyName}`
    : listing.location.regencyName;

  const priceLabel = isFree
    ? "Gratis"
    : formatRupiah(listing.pricePerUnit ?? 0);
  const priceUnitLabel = isFree ? undefined : `/ ${listing.unit}`;
  const ctaLabel = isFree ? "Ajukan" : "Beli Sekarang";

  const handleCartToggle = (nextInCart: boolean) => {
    toast.add({
      title: nextInCart ? "Ditambahkan ke keranjang" : "Dihapus dari keranjang",
      description: listing.title,
      type: nextInCart ? "success" : "info",
    });
  };

  return (
    <article className="h-full">
      <ProductCardTwo
        name={listing.title}
        category={categoryLabel}
        priceLabel={priceLabel}
        priceUnitLabel={priceUnitLabel}
        imageUrl={listing.thumbnailUrl}
        href={`/listings/${listing.id}`}
        ctaLabel={ctaLabel}
        onCartToggle={handleCartToggle}
        onNavigate={onNavigate}
        badge={
          isFree ? (
            <span className="bg-success text-success-foreground inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold shadow-xs">
              <Gift className="size-3" aria-hidden="true" />
              <span>Gratis</span>
            </span>
          ) : null
        }
        meta={
          <div className="text-muted-foreground flex flex-col gap-1 text-xs">
            <p className="numeric">
              Stok {formattedStock} {listing.unit}
            </p>
            <p className="flex items-center gap-1 truncate">
              <MapPin className="size-3 shrink-0" aria-hidden="true" />
              <span className="truncate">{locationLabel}</span>
            </p>
            <div className="border-border mt-1 flex items-center justify-between gap-1.5 border-t pt-2">
              <span className="text-foreground/85 truncate text-xs font-medium">
                {listing.supplier.businessName || "Pemasok Swith"}
              </span>
              {listing.supplier.isVerified ? (
                <BadgeCheck
                  aria-label="Pemasok terverifikasi"
                  className="text-primary size-3.5 shrink-0"
                />
              ) : null}
            </div>
          </div>
        }
      />
    </article>
  );
};
