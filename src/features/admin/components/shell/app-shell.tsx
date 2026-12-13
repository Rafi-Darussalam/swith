import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";

import { AppHeader } from "./app-header";
import { AppSidebar } from "./app-sidebar";

export const AppShell = ({ children }: { children: React.ReactNode }) => (
  <SidebarProvider className="[--app-wrapper-max-width:80rem] [--app-header-height:3.5rem]">
    <AppSidebar />
    <SidebarInset className="bg-background">
      <AppHeader />
      <div className="mx-auto flex w-full max-w-(--app-wrapper-max-width) flex-1 flex-col p-4 md:p-6">{children}</div>
    </SidebarInset>
  </SidebarProvider>
);
