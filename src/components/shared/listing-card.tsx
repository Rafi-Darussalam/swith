import { BadgeCheck } from "lucide-react";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";

export type ListingCardProps = {
  id: string;
  href?: string;
  name: string;
  category: string;
  listingType: "free" | "paid";
  pricePerUnit?: number;
  unit?: string;
  stock: number;
  city: string;
  district: string;
  imageUrl: string;
  isVerifiedSupplier?: boolean;
  className?: string;
};

const formatRupiah = (amount: number): string => {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount);
};

export const ListingCard = ({
  id,
  href,
  name,
  category,
  listingType,
  pricePerUnit,
  unit = "unit",
  stock,
  city,
  district,
  imageUrl,
  isVerifiedSupplier = false,
  className,
}: ListingCardProps) => {
  const targetHref = href ?? `/listings/${id}`;
  const isPaid = listingType === "paid";

  return (
    <Card className={cn("w-full py-0 shadow-none", className)}>
      <CardContent className="p-3 sm:p-4 md:p-5">
        {/* Listing Image */}
        <div className="relative mb-3 sm:mb-4">
          <div className="bg-muted relative flex h-[140px] items-center justify-center overflow-hidden rounded-lg sm:h-[180px] md:h-[220px]">
            <img
              src={imageUrl}
              alt={name}
              className="h-full w-full object-cover"
            />

            <Badge
              variant={isPaid ? "default" : "secondary"}
              className="absolute top-2 right-2 text-[10px] sm:text-xs"
            >
              {isPaid ? "Berbayar" : "Gratis"}
            </Badge>
          </div>
        </div>

        {/* Listing Info */}
        <div className="mb-3 sm:mb-4">
          <div className="mb-1 flex items-center justify-between gap-1.5">
            <span className="text-muted-foreground truncate text-[11px] sm:text-xs">
              {category}
            </span>
            {isVerifiedSupplier && (
              <Badge
                variant="outline"
                className="shrink-0 gap-1 px-1.5 py-0 text-[10px]"
              >
                <BadgeCheck
                  className="text-primary size-3"
                  aria-hidden="true"
                />
                <span className="hidden sm:inline">Terverifikasi</span>
              </Badge>
            )}
          </div>
          <CardTitle className="mb-1.5 line-clamp-2 text-sm leading-tight sm:text-base md:text-lg">
            {name}
          </CardTitle>
          <CardDescription className="line-clamp-1 text-xs sm:text-sm">
            Stok: {stock} {unit} · {district}, {city}
          </CardDescription>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          {isPaid && typeof pricePerUnit === "number" ? (
            <p className="text-sm font-bold sm:text-lg">
              {formatRupiah(pricePerUnit)}
              <span className="text-muted-foreground text-[11px] font-normal sm:text-xs">
                /{unit}
              </span>
            </p>
          ) : (
            <p className="text-muted-foreground text-xs font-semibold sm:text-sm">
              Gratis
            </p>
          )}

          <Button
            size="sm"
            className="w-full sm:w-auto"
            render={<Link href={targetHref} />}
          >
            Lihat Detail
          </Button>
        </div>
      </CardContent>
    </Card>
  );
};
