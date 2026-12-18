"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { Dock, DockItem } from "@/components/motion/dock";
import { useMainNavigation } from "@/components/shared/main-navigation";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

const HIDDEN_PREFIXES = ["/admin", "/login", "/register"];

export const MobileDock = () => {
  const pathname = usePathname();
  const { items } = useMainNavigation();

  const isHidden = HIDDEN_PREFIXES.some((prefix) =>
    pathname.startsWith(prefix),
  );

  if (isHidden) {
    return null;
  }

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
          {items.map((item) => {
            const Icon = item.icon;
            const isActive =
              pathname === item.href || pathname.startsWith(`${item.href}/`);

            return (
              <Tooltip key={item.href}>
                <TooltipTrigger
                  render={
                    <Link
                      href={item.href}
                      aria-label={item.label}
                      aria-current={isActive ? "page" : undefined}
                      className="flex size-full items-center justify-center rounded-full"
                    />
                  }
                >
                  <Icon className="size-5" aria-hidden="true" />
                  <span className="sr-only">{item.label}</span>
                </TooltipTrigger>
                <TooltipContent side="top">{item.label}</TooltipContent>
              </Tooltip>
            );
          })}
        </Dock>
      </div>
    </nav>
  );
};
