"use client";

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
} from "@/components/ui/breadcrumb";
import { Separator } from "@/components/ui/separator";
import { CustomTrigger } from "@/features/admin/components/shell/custom-trigger";
import { NavUser } from "@/features/admin/components/shell/nav-user";
import { ThemeSwitcher } from "@/features/admin/components/shell/theme-switcher";

export function AppHeader({ user }: { user: { name: string; email: string } }) {
  return (
    <header className="bg-background sticky top-0 z-50 flex h-(--app-header-height) w-full shrink-0 items-center justify-between gap-2 border-b px-4 md:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <CustomTrigger place="navbar" />
        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbPage>Dashboard</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </div>
      <div className="flex shrink-0 items-center gap-3">
        <ThemeSwitcher />
        <span className="text-muted-foreground hidden text-xs sm:inline">Admin</span>
        <Separator className="h-4" orientation="vertical" />
        <NavUser name={user.name} email={user.email} />
      </div>
    </header>
  );
}
