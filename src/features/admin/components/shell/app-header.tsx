"use client";

import { usePathname } from "next/navigation";

import { Breadcrumb, BreadcrumbItem, BreadcrumbList, BreadcrumbPage } from "@/components/ui/breadcrumb";
import { Separator } from "@/components/ui/separator";

import { CustomTrigger } from "./custom-trigger";
import { NavUser } from "./nav-user";

export const AppHeader = () => {
  const pathname = usePathname();
  const title = pathname.startsWith("/admin/verifications/") ? "Detail pengajuan" : "Antrean pemasok";

  return (
    <header className="bg-background sticky top-0 z-50 flex h-(--app-header-height) w-full shrink-0 items-center justify-between gap-2 border-b px-4 md:px-6">
      <div className="flex items-center gap-3"><CustomTrigger place="navbar" /><Separator orientation="vertical" className="h-4" /><Breadcrumb><BreadcrumbList><BreadcrumbItem><BreadcrumbPage>{title}</BreadcrumbPage></BreadcrumbItem></BreadcrumbList></Breadcrumb></div>
      <NavUser />
    </header>
  );
};
