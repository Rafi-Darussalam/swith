"use client";

import { LogOut, User } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { authClient } from "@/lib/auth-client";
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
  const router = useRouter();
  const { data: session, isPending } = authClient.useSession();
  const [isSigningOut, setIsSigningOut] = useState(false);

  const navItems =
    session?.user?.role === "pemasok"
      ? [
          NAV_ITEMS[0],
          { href: "/supplier/listings", label: "Barang Saya" },
          NAV_ITEMS[1],
          NAV_ITEMS[2],
        ]
      : NAV_ITEMS;

  const handleSignOut = async () => {
    if (isSigningOut) return;

    setIsSigningOut(true);

    try {
      const result = await authClient.signOut();

      if (result.error) {
        toast.add({
          title: "Logout gagal",
          description: "Sesi belum dapat diakhiri. Silakan coba lagi.",
          type: "error",
        });
        return;
      }

      router.replace("/login");
      router.refresh();
    } catch {
      toast.add({
        title: "Logout gagal",
        description: "Tidak dapat terhubung ke layanan. Silakan coba lagi.",
        type: "error",
      });
    } finally {
      setIsSigningOut(false);
    }
  };

  return (
    <header className="bg-background/95 fixed inset-x-0 top-0 z-40 border-b">
      <div className="mx-auto flex h-14 w-full max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          aria-label="Swith, ke beranda"
          className="flex h-9 shrink-0 items-center"
        >
          <Image
            src="/logo/02-swith-logo-horizontal.svg"
            alt="Swith"
            width={460}
            height={150}
            priority
            className="h-7 w-auto"
          />
        </Link>

        <nav
          aria-label="Navigasi utama"
          className="flex min-w-0 items-center gap-1"
        >
          {navItems.map((item) => {
            const active = isActivePath(pathname, item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "hidden rounded-md px-3 py-2 text-sm font-medium transition-colors sm:inline-flex",
                  active
                    ? "bg-muted text-foreground"
                    : "text-muted-foreground hover:bg-muted/70 hover:text-foreground"
                )}
              >
                {item.label}
              </Link>
            );
          })}

          <Link
            href="/profile"
            aria-label="Profil"
            aria-current={
              isActivePath(pathname, "/profile") ? "page" : undefined
            }
            className={cn(
              "inline-flex size-9 items-center justify-center rounded-md transition-colors",
              isActivePath(pathname, "/profile") ||
                isActivePath(pathname, "/supplier/listings")
                ? "bg-muted text-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            )}
          >
            <User className="size-4" aria-hidden="true" />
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
              <LogOut className="size-4" aria-hidden="true" />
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
