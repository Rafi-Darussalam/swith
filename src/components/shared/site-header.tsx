"use client";

import { User } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/", label: "Jelajah" },
  { href: "/orders", label: "Pesanan" },
  { href: "/free-requests", label: "Permintaan" },
] as const;

const isActivePath = (pathname: string, href: string) =>
  href === "/" ? pathname === "/" : pathname.startsWith(href);

export const SiteHeader = () => {
  const pathname = usePathname();
  const [isScrolled, setIsScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 8);
    };

    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });

    return () => {
      window.removeEventListener("scroll", handleScroll);
    };
  }, []);

  return (
    <header className="fixed inset-x-0 top-0 z-40">
      <div
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-x-0 top-0 h-full transition-opacity duration-300",
          isScrolled ? "opacity-100" : "opacity-0"
        )}
      >
        <div className="from-background via-background/80 absolute inset-0 bg-linear-to-b to-transparent" />

        <div className="absolute inset-0 mask-b-from-0% mask-b-to-100% backdrop-blur-xs" />

        <div className="absolute inset-0 mask-b-from-0% mask-b-to-60% backdrop-blur-sm" />
      </div>

      <div className="relative mx-auto flex w-full max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <Link
          href="/"
          aria-label="Swith, ke beranda"
          className="flex h-8 shrink-0 items-center"
        >
          <Image
            src="/logo/02-swith-logo-horizontal.svg"
            alt="Swith"
            width={460}
            height={150}
            preload
            className="h-7 w-auto"
          />
        </Link>

        <nav
          aria-label="Navigasi utama"
          className="hidden items-center gap-1 sm:flex"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = isActivePath(pathname, item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "rounded-full px-4 py-2 text-sm font-medium transition-colors",
                  isActive
                    ? "bg-background/70 text-foreground"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {item.label}
              </Link>
            );
          })}

          <span aria-hidden className="bg-border mx-1 h-6 w-px self-center" />

          <Link
            href="/profile"
            aria-label="Profil"
            aria-current={
              isActivePath(pathname, "/profile") ? "page" : undefined
            }
            className={cn(
              "flex size-9 items-center justify-center rounded-full border transition-colors",
              isActivePath(pathname, "/profile")
                ? "border-border bg-background/70 text-foreground"
                : "text-muted-foreground hover:text-foreground border-transparent"
            )}
          >
            <User className="size-4" aria-hidden />
          </Link>
        </nav>
      </div>
    </header>
  );
};
