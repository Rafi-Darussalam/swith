"use client";

import { SidebarTrigger, useSidebar } from "@/components/ui/sidebar";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";

type Place = "sidebar" | "navbar";

export const CustomTrigger = ({ place }: { place: Place }) => {
  const isMobile = useIsMobile();
  const { open, openMobile } = useSidebar();
  const sidebarOpen = isMobile ? openMobile : open;

  return (
    <SidebarTrigger
      className={cn(
        "transition-opacity duration-0 ease-out motion-reduce:transition-none",
        !sidebarOpen &&
          place === "navbar" &&
          "fill-mode-forwards delay-100 duration-300",
        sidebarOpen &&
          place === "navbar" &&
          "absolute left-0 top-1/2 -translate-y-1/2 pointer-events-none opacity-0",
        !sidebarOpen && place === "sidebar" && "pointer-events-none opacity-0",
      )}
    />
  );
};
