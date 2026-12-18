import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";

import { AppHeader } from "./app-header";
import { AppSidebar } from "./app-sidebar";
import type { AdminIdentity } from "./nav-user";

export const AppShell = ({
  children,
  admin,
}: {
  children: React.ReactNode;
  admin: AdminIdentity;
}) => (
  <SidebarProvider
    className={cn(
      "[--app-wrapper-max-width:80rem]",
      "[--app-header-height:3rem]",
      "bg-white",
    )}
  >
    <AppSidebar />
    <SidebarInset className="min-w-0 bg-white">
      <AppHeader admin={admin} />
      <main
        className={cn(
          "flex min-w-0 flex-1 flex-col p-4 md:p-6",
          "mx-auto w-full max-w-(--app-wrapper-max-width)",
        )}
      >
        {children}
      </main>
    </SidebarInset>
  </SidebarProvider>
);
