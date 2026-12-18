"use client";

import { Package, ShoppingCart } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { MouseEvent, ReactNode } from "react";
import { useState } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";

export interface ProductCardTwoProps {
  name: string;
  category: string;
  priceLabel: string;
  priceUnitLabel?: string;
  imageUrl?: string | null;
  href: string;
  ctaLabel?: string;
  badge?: ReactNode;
  meta?: ReactNode;
  onCartToggle?: (nextInCart: boolean) => void;
  onNavigate?: () => void;
  className?: string;
}

export const ProductCardTwo = ({
  name,
  category,
  priceLabel,
  priceUnitLabel,
  imageUrl,
  href,
  ctaLabel = "Beli Sekarang",
  badge,
  meta,
  onCartToggle,
  onNavigate,
  className,
}: ProductCardTwoProps) => {
  const [isInCart, setIsInCart] = useState(false);

  const handleLinkClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }

    onNavigate?.();
  };

  const handleToggleCart = () => {
    const nextState = !isInCart;

    setIsInCart(nextState);
    onCartToggle?.(nextState);
  };

  return (
    <Card
      className={cn(
        "not-prose mx-auto flex h-full w-full flex-col overflow-hidden rounded-3xl border-0 p-0",
        className,
      )}
    >
      <CardContent className="flex flex-1 flex-col gap-0 overflow-hidden p-0">
        <Link
          href={href}
          onClick={handleLinkClick}
          className="bg-muted focus-visible:ring-ring/50 relative block aspect-3/2 w-full overflow-hidden outline-none focus-visible:ring-3 focus-visible:ring-inset"
        >
          {imageUrl ? (
            <Image
              src={imageUrl}
              alt={name}
              fill
              unoptimized
              sizes="(max-width: 639px) 50vw, (max-width: 1023px) 33vw, (max-width: 1279px) 25vw, 20vw"
              className="object-cover transition-transform duration-300 ease-out group-hover/card:scale-[1.03]"
            />
          ) : (
            <div className="text-muted-foreground flex size-full flex-col items-center justify-center gap-1.5">
              <Package className="size-6" aria-hidden="true" />
              <span className="text-xs font-medium">Foto belum tersedia</span>
            </div>
          )}

          {badge ? (
            <div className="absolute top-3 left-3 z-10">{badge}</div>
          ) : null}
        </Link>

        <div className="bg-card relative z-10 -mt-8 flex flex-1 flex-col rounded-t-3xl p-4 sm:-mt-10 sm:p-5">
          <div className="mb-3 flex flex-col gap-2">
            <div className="min-w-0">
              <CardTitle className="line-clamp-2 text-sm leading-snug font-semibold sm:text-base">
                <Link
                  href={href}
                  onClick={handleLinkClick}
                  className="hover:text-primary focus-visible:text-primary outline-none transition-colors"
                >
                  {name}
                </Link>
              </CardTitle>
              <CardDescription className="mt-0.5 truncate text-xs">
                {category}
              </CardDescription>
            </div>

            <p className="numeric text-foreground text-lg font-bold tracking-tight sm:text-xl">
              {priceLabel}
              {priceUnitLabel ? (
                <span className="text-muted-foreground text-xs font-normal">
                  {" "}
                  {priceUnitLabel}
                </span>
              ) : null}
            </p>
          </div>

          {meta ? <div className="mb-4">{meta}</div> : null}

          <div className="mt-auto flex items-center justify-between gap-2">
            <Link
              href={href}
              onClick={handleLinkClick}
              className={cn(
                buttonVariants({ size: "sm" }),
                "flex-1 sm:h-9 sm:px-3",
              )}
            >
              {ctaLabel}
            </Link>
            <Button
              type="button"
              size="icon-sm"
              variant={isInCart ? "secondary" : "outline"}
              onClick={handleToggleCart}
              aria-pressed={isInCart}
              aria-label={
                isInCart
                  ? `Hapus ${name} dari keranjang`
                  : `Tambah ${name} ke keranjang`
              }
              className="sm:size-9"
            >
              <ShoppingCart
                aria-hidden="true"
                className={cn(
                  "size-4 transition-colors",
                  isInCart
                    ? "text-primary"
                    : "text-muted-foreground hover:text-primary",
                )}
              />
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};
