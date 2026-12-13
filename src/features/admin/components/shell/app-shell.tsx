import type { ReactNode } from "react";

import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { AppHeader } from "@/features/admin/components/shell/app-header";
import { AppSidebar } from "@/features/admin/components/shell/app-sidebar";
import { cn } from "@/lib/utils";

export function AppShell({
  children,
  user,
}: {
  children: ReactNode;
  user: { name: string; email: string };
}) {
  return (
    <SidebarProvider className={cn("[--app-wrapper-max-width:80rem]", "[--app-header-height:3rem]")}>
      <AppSidebar pathname="/admin" />
      <SidebarInset className="bg-muted dark:bg-background">
        <AppHeader user={user} />
        <main className="mx-auto flex w-full max-w-(--app-wrapper-max-width) flex-1 flex-col p-4 md:p-6">
          {children}
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}
