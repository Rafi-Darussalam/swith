import { BadgeCheck, Gift, MapPin, Package } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

import {
  CATEGORY_LABELS,
  formatRupiah,
  formatStockNumber,
} from "@/features/explore/dummy-listings";
import type { PublicListingItem } from "@/features/listing/public-listings";

interface ListingCardProps {
  listing: PublicListingItem;
}

export const ListingCard = ({ listing }: ListingCardProps) => {
  const categoryLabel = CATEGORY_LABELS[listing.category];
  const formattedStock = formatStockNumber(listing.stockQuantity);
  const isFree =
    listing.listingType === "free" || listing.pricePerUnit === null;
  const locationLabel = listing.location.districtName
    ? `${listing.location.districtName}, ${listing.location.regencyName}`
    : listing.location.regencyName;

  return (
    <article className="group border-border bg-card hover:border-ring/70 flex h-full flex-col overflow-hidden rounded-xl border transition-colors">
      <Link
        href={`/listings/${listing.id}`}
        className="focus-visible:ring-ring/50 flex h-full flex-col outline-none focus-visible:ring-3 focus-visible:ring-inset"
      >
        <div className="bg-muted relative aspect-4/3 w-full overflow-hidden">
          {listing.thumbnailUrl ? (
            <Image
              src={listing.thumbnailUrl}
              alt={listing.title}
              fill
              unoptimized
              sizes="(max-width: 639px) 50vw, (max-width: 1023px) 33vw, (max-width: 1279px) 25vw, 20vw"
              className="object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
            />
          ) : (
            <div className="text-muted-foreground flex size-full flex-col items-center justify-center gap-1.5">
              <Package className="size-6" aria-hidden="true" />
              <span className="text-xs font-medium">Foto belum tersedia</span>
            </div>
          )}

          {isFree ? (
            <span className="bg-success text-success-foreground absolute top-2.5 left-2.5 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold shadow-xs">
              <Gift className="size-3" aria-hidden="true" />
              <span>Gratis</span>
            </span>
          ) : null}
        </div>

        <div className="flex flex-1 flex-col gap-2 p-3 sm:p-4">
          <span className="bg-secondary text-muted-foreground w-fit rounded-md px-2 py-0.5 text-xs font-medium">
            {categoryLabel}
          </span>

          <h2 className="text-card-foreground group-hover:text-primary line-clamp-2 text-sm leading-snug font-semibold transition-colors sm:text-base">
            {listing.title}
          </h2>

          <div className="mt-0.5">
            {isFree ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="bg-success text-success-foreground inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold">
                  Gratis
                </span>
                <span className="text-muted-foreground text-xs">
                  Ajukan permintaan
                </span>
              </div>
            ) : (
              <p className="numeric text-primary text-sm font-semibold sm:text-base">
                {formatRupiah(listing.pricePerUnit ?? 0)}
                <span className="text-muted-foreground text-xs font-normal sm:text-[13px]">
                  {" "}
                  / {listing.unit}
                </span>
              </p>
            )}
          </div>

          <div className="text-muted-foreground mt-auto flex flex-col gap-1.5 pt-2 text-xs sm:text-[13px]">
            <p className="numeric">
              Stok {formattedStock} {listing.unit}
            </p>
            <p className="flex items-center gap-1 truncate">
              <MapPin className="size-3 shrink-0" aria-hidden="true" />
              <span className="truncate">{locationLabel}</span>
            </p>

            <div className="border-border flex flex-wrap items-center justify-between gap-1.5 border-t pt-2">
              <span className="text-foreground/85 truncate text-xs font-medium">
                {listing.supplier.businessName || "Pemasok Swith"}
              </span>
              {listing.supplier.isVerified ? (
                <span className="bg-primary/10 text-primary inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium">
                  <BadgeCheck className="size-3" aria-hidden="true" />
                  <span>Terverifikasi</span>
                </span>
              ) : null}
            </div>
          </div>
        </div>
      </Link>
    </article>
  );
};
