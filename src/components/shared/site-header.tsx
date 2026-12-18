"use client";

import { LogOut } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { useMainNavigation } from "@/components/shared/main-navigation";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { toast } from "@/components/ui/toast";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/utils";

const isActivePath = (pathname: string, href: string) =>
  pathname === href || pathname.startsWith(`${href}/`);

export const SiteHeader = () => {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { session, isPending, items } = useMainNavigation();
  const [isScrolled, setIsScrolled] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);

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

      queryClient.clear();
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
    <header
      className={cn(
        "fixed inset-x-0 top-0 z-40 transition-colors duration-200",
        isScrolled ? "bg-background border-b" : "bg-transparent",
      )}
    >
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
          {items.map((item) => {
            const Icon = item.icon;
            const isActive = isActivePath(pathname, item.href);

            return (
              <Tooltip key={item.href}>
                <TooltipTrigger
                  render={
                    <Button
                      render={<Link href={item.href} />}
                      nativeButton={false}
                      aria-label={item.label}
                      aria-current={isActive ? "page" : undefined}
                      className={cn(
                        "hidden rounded-full sm:inline-flex",
                        isActive &&
                          "border-primary/50 bg-primary/5 text-foreground",
                      )}
                      size="icon"
                      variant="outline"
                    />
                  }
                >
                  <Icon className="size-4" aria-hidden="true" />
                  <span className="sr-only">{item.label}</span>
                </TooltipTrigger>
                <TooltipContent side="bottom">{item.label}</TooltipContent>
              </Tooltip>
            );
          })}

          {!isPending && session?.user ? (
            <>
              <span
                aria-hidden
                className="bg-border mx-1 hidden h-6 w-px self-center sm:block"
              />

              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      aria-label={isSigningOut ? "Sedang keluar" : "Keluar"}
                      disabled={isSigningOut}
                      onClick={() => {
                        void handleSignOut();
                      }}
                      className="rounded-full"
                      size="icon"
                      variant="destructive"
                    />
                  }
                >
                  <LogOut className="size-4" aria-hidden="true" />
                </TooltipTrigger>
                <TooltipContent side="bottom">Keluar</TooltipContent>
              </Tooltip>
            </>
          ) : null}
        </nav>
      </div>
    </header>
  );
};
