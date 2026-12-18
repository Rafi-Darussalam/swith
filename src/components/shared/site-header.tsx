"use client";

import { LogOut, Plus, User } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import {
  getHeaderNavItems,
  isActiveNavPath,
  isSupplierRole,
} from "@/components/shared/navigation";
import { Button, buttonVariants } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/utils";

export const SiteHeader = () => {
  const pathname = usePathname();
  const router = useRouter();
  const { data: session, isPending } = authClient.useSession();
  const [isScrolled, setIsScrolled] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const userRole = session?.user?.role;
  const isSupplier = isSupplierRole(userRole);
  const navItems = getHeaderNavItems(userRole);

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

  const handleSignOut = async () => {
    if (isSigningOut) {
      return;
    }

    setIsSigningOut(true);

    try {
      const result = await authClient.signOut();

      if (result.error) {
        toast.add({
          title: "Logout gagal",
          description: "Sesi belum dapat diakhiri. Silakan coba lagi.",
          type: "error",
        });
        setIsSigningOut(false);

        return;
      }

      setIsSigningOut(false);
      router.replace("/login");
      router.refresh();
    } catch {
      setIsSigningOut(false);
      toast.add({
        title: "Logout gagal",
        description: "Tidak dapat terhubung ke layanan. Silakan coba lagi.",
        type: "error",
      });
    }
  };

  return (
    <header className="fixed inset-x-0 top-0 z-40">
      <div
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-x-0 top-0 h-full transition-opacity duration-300",
          isScrolled ? "opacity-100" : "opacity-0",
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

        <nav aria-label="Navigasi utama" className="flex items-center gap-1">
          {navItems.map((item) => {
            const isActive = isActiveNavPath(pathname, item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "hidden rounded-full px-4 py-2 text-sm font-medium transition-colors sm:inline-flex",
                  isActive
                    ? "bg-background/70 text-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {item.label}
              </Link>
            );
          })}

          {isSupplier ? (
            <Link
              href="/supplier/listings/new"
              aria-current={
                isActiveNavPath(pathname, "/supplier/listings/new")
                  ? "page"
                  : undefined
              }
              className={cn(
                buttonVariants({ size: "sm" }),
                "ml-1 hidden rounded-full px-3.5 sm:inline-flex",
              )}
            >
              <Plus className="size-4" aria-hidden />
              <span>Buat Listing</span>
            </Link>
          ) : null}

          <span
            aria-hidden
            className="bg-border mx-1 hidden h-6 w-px self-center sm:block"
          />

          <Link
            href="/profile"
            aria-label="Profil"
            aria-current={
              isActiveNavPath(pathname, "/profile") ? "page" : undefined
            }
            className={cn(
              "hidden size-9 items-center justify-center rounded-full border transition-colors sm:flex",
              isActiveNavPath(pathname, "/profile")
                ? "border-border bg-background/70 text-foreground"
                : "text-muted-foreground hover:text-foreground border-transparent",
            )}
          >
            <User className="size-4" aria-hidden />
          </Link>

          {!isPending && session?.user ? (
            <Button
              aria-label="Keluar"
              disabled={isSigningOut}
              onClick={() => {
                void handleSignOut();
              }}
              size="sm"
              variant="ghost"
            >
              <LogOut className="size-4" aria-hidden />
              <span className="hidden sm:inline">
                {isSigningOut ? "Keluar..." : "Keluar"}
              </span>
            </Button>
          ) : null}
        </nav>
      </div>
    </header>
  );
};
