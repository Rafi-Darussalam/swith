"use client";

import { Home, Package, ShoppingBag, User } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { Dock, DockItem } from "@/components/motion/dock";
import { authClient } from "@/lib/auth-client";

const HIDDEN_PREFIXES = ["/admin", "/login", "/register"];

const REQUESTER_DOCK_ITEMS = [
  { href: "/", label: "Jelajah", icon: Home },
  { href: "/orders", label: "Pesanan", icon: ShoppingBag },
  { href: "/free-requests", label: "Permintaan", icon: Package },
  { href: "/profile", label: "Profil", icon: User },
] as const;

const SUPPLIER_DOCK_ITEMS = [
  { href: "/", label: "Jelajah", icon: Home },
  { href: "/supplier/listings", label: "Barang", icon: Package },
  { href: "/orders", label: "Pesanan", icon: ShoppingBag },
  { href: "/profile", label: "Profil", icon: User },
] as const;

export const MobileDock = () => {
  const pathname = usePathname();
  const { data: session } = authClient.useSession();

  if (HIDDEN_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    return null;
  }

  const items =
    session?.user?.role === "pemasok"
      ? SUPPLIER_DOCK_ITEMS
      : REQUESTER_DOCK_ITEMS;

  return (
    <nav
      aria-label="Navigasi utama"
      className="fixed inset-x-0 bottom-0 z-50 px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:hidden"
    >
      <Dock className="mx-auto w-full max-w-md items-center justify-around border border-border bg-background px-3 shadow-none">
        {items.map((item) => {
          const Icon = item.icon;
          const active =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.href);

          return (
            <DockItem key={item.href} active={active}>
              <Link
                href={item.href}
                aria-label={item.label}
                aria-current={active ? "page" : undefined}
                className="flex size-full items-center justify-center rounded-full"
              >
                <Icon className="size-5" aria-hidden="true" />
              </Link>
            </DockItem>
          );
        })}
      </Dock>
    </nav>
  );
};
