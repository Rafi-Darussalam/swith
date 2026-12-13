"use client";

import { usePathname } from "next/navigation";
import { SettingsIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";

import { AppSearch } from "./app-search";
import { navGroups } from "./app-shared";
import { CustomTrigger } from "./custom-trigger";
import { LatestChange } from "./latest-change";
import { LogoIcon } from "./logo";
import { ThemeSwitcher } from "./theme-switcher";

export const AppSidebar = ({ pathname }: { pathname?: string }) => {
  const currentPath = usePathname();

  return (
    <Sidebar
      className={cn(
        "*:data-[slot=sidebar-inner]:bg-background",
        "transition-all group-data-[collapsible=offcanvas]:top-[calc(var(--app-header-height)*0.5)]"
      )}
      collapsible="offcanvas"
      variant="sidebar"
    >
      <SidebarHeader className="h-(--app-header-height,3rem) flex-row items-center justify-between">
        <Button
          variant="ghost"
          render={<a aria-label="Efferd home" href="#link" />}
          nativeButton={false}
        >
          <LogoIcon />
          <span className="font-medium">Efferd</span>
        </Button>
        <CustomTrigger place="sidebar" />
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <AppSearch />
        </SidebarGroup>
        {navGroups.map((group) => (
          <SidebarGroup key={group.label}>
            <SidebarGroupLabel className="group-data-[collapsible=icon]:pointer-events-none">
              {group.label}
            </SidebarGroupLabel>
            <SidebarMenu>
              {group.items.map((item) => {
                const isActive = item.path
                  ? item.path.startsWith("#/")
                    ? item.path === pathname && currentPath === "/admin"
                    : currentPath === item.path ||
                      currentPath.startsWith(item.path + "/")
                  : false;

                return (
                  <SidebarMenuItem key={item.title}>
                    <SidebarMenuButton
                      isActive={isActive}
                      tooltip={item.title}
                      render={
                        <a
                          aria-label={item.title}
                          href={item.path}
                          aria-current={isActive ? "page" : undefined}
                        />
                      }
                    >
                      {item.icon}
                      <span>{item.title}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroup>
        ))}
      </SidebarContent>
      <SidebarFooter className="px-4">
        <LatestChange />
        <div className="flex items-center pt-4 pb-2">
          <ThemeSwitcher />
          <Button
            className="text-muted-foreground"
            size="icon-sm"
            variant="ghost"
            render={<a aria-label="Settings" href="#/settings" />}
            nativeButton={false}
          >
            <SettingsIcon />
          </Button>
        </div>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
};
