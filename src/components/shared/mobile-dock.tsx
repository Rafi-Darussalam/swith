"use client";

import { Home, Package, Plus, ShoppingBag, User } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { Dock, DockItem } from "@/components/motion/dock";
import {
  getMobileDockItems,
  isActiveNavPath,
  type MobileDockIcon,
} from "@/components/shared/navigation";
import { authClient } from "@/lib/auth-client";

const HIDDEN_PREFIXES = ["/admin", "/login", "/register"];

const DOCK_ICON_MAP = {
  home: Home,
  package: Package,
  plus: Plus,
  "shopping-bag": ShoppingBag,
  user: User,
} as const satisfies Record<MobileDockIcon, typeof Home>;

export const MobileDock = () => {
  const pathname = usePathname();
  const { data: session } = authClient.useSession();

  const isHidden = HIDDEN_PREFIXES.some((prefix) =>
    pathname.startsWith(prefix),
  );

  if (isHidden) {
    return null;
  }

  const dockItems = getMobileDockItems(session?.user?.role);

  return (
    <nav
      aria-label="Navigasi utama"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-50 sm:hidden"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 h-32"
      >
        <div className="from-background via-background/70 absolute inset-0 bg-linear-to-t to-transparent" />

        <div className="absolute inset-0 mask-t-from-0% mask-t-to-100% backdrop-blur-xs" />

        <div className="absolute inset-0 mask-t-from-0% mask-t-to-60% backdrop-blur-sm" />
      </div>

      <div className="relative px-4 pb-4">
        <Dock className="pointer-events-auto w-full items-center justify-around px-3 shadow-none">
          {dockItems.map((item) => {
            const Icon = DOCK_ICON_MAP[item.icon];
            const isActive = isActiveNavPath(pathname, item.href);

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
      </div>
    </nav>
  );
};
