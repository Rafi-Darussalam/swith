"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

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

import { ADMIN_ROOT_PATH, isNavItemActive, navGroups } from "./app-shared";
import { CustomTrigger } from "./custom-trigger";
import { LogoIcon } from "./logo";
import { ThemeSwitcher } from "./theme-switcher";

export const AppSidebar = () => {
  const pathname = usePathname();

  return (
    <Sidebar
      className={cn(
        "*:data-[slot=sidebar-inner]:bg-background",
        "transition-all group-data-[collapsible=offcanvas]:top-[calc(var(--app-header-height)*0.5)]",
      )}
      collapsible="offcanvas"
      variant="sidebar"
    >
      <SidebarHeader className="h-(--app-header-height,3rem) flex-row items-center justify-between">
        <Button
          variant="ghost"
          render={
            <Link
              aria-label="Swith Admin, ke dashboard"
              href={ADMIN_ROOT_PATH}
            />
          }
          nativeButton={false}
        >
          <LogoIcon />
          <span className="font-medium">Swith Admin</span>
        </Button>
        <CustomTrigger place="sidebar" />
      </SidebarHeader>
      <SidebarContent>
        {navGroups.map((group) => (
          <SidebarGroup key={group.label}>
            <SidebarGroupLabel className="group-data-[collapsible=icon]:pointer-events-none">
              {group.label}
            </SidebarGroupLabel>
            <SidebarMenu>
              {group.items.map((item) => (
                <SidebarMenuItem key={item.path}>
                  <SidebarMenuButton
                    isActive={isNavItemActive(pathname, item.path)}
                    tooltip={item.title}
                    render={<Link href={item.path} />}
                  >
                    {item.icon}
                    <span>{item.title}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroup>
        ))}
      </SidebarContent>
      <SidebarFooter className="px-4">
        <div className="flex items-center pt-4 pb-2">
          <ThemeSwitcher />
        </div>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
};
