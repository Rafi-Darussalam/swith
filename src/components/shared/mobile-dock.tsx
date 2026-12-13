"use client";

import { Home, User } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/utils";

const HIDDEN_PREFIXES = ["/admin", "/login", "/register"];

export const MobileDock = () => {
  const pathname = usePathname();
  const { data: session, isPending } = authClient.useSession();
  if (HIDDEN_PREFIXES.some((prefix) => pathname.startsWith(prefix))) return null;

  const homeItem = { href: "/", label: "Jelajah", icon: Home };
  const items = isPending
    ? [homeItem]
    : session?.user
      ? [homeItem, { href: "/profile", label: "Profil", icon: User }]
      : [homeItem, { href: "/login", label: "Masuk", icon: User }];

  return (
    <nav aria-label="Navigasi utama" className="fixed inset-x-0 bottom-0 z-50 px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:hidden">
      <div className="mx-auto grid max-w-xs grid-cols-2 rounded-2xl border bg-background p-1 shadow-lg shadow-foreground/5">
        {items.map((item) => {
          const Icon = item.icon;
          const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
          return (
            <Link key={item.href} href={item.href} aria-label={item.label} aria-current={active ? "page" : undefined}
              className={cn("flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl text-[11px] font-medium transition-colors", active ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground")}>
              <Icon className="size-5" aria-hidden="true" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
};
