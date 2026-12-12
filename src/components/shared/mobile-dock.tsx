"use client";

import { Home, Package, ShoppingBag, User } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { Dock, DockItem } from "@/components/motion/dock";

const HIDDEN_PREFIXES = ["/admin", "/login", "/register"];

const DOCK_ITEMS = [
  { href: "/", label: "Jelajah", icon: Home },
  { href: "/orders", label: "Pesanan", icon: ShoppingBag },
  { href: "/free-requests", label: "Permintaan", icon: Package },
  { href: "/profile", label: "Profil", icon: User },
] as const;

export const MobileDock = () => {
  const pathname = usePathname();

  const isHidden = HIDDEN_PREFIXES.some((prefix) =>
    pathname.startsWith(prefix)
  );

  if (isHidden) {
    return null;
  }

  return (
    <nav
      aria-label="Navigasi utama"
      className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-center px-4"
    >
      <Dock className="pointer-events-auto">
        {DOCK_ITEMS.map((item) => {
          const Icon = item.icon;

          const isActive =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.href);

          return (
            <DockItem key={item.href} active={isActive}>
              <Link
                href={item.href}
                aria-label={item.label}
                aria-current={isActive ? "page" : undefined}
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
