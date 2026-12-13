"use client";

import Link from "next/link";

import { Button } from "@/components/ui/button";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar";
import { CustomTrigger } from "@/features/admin/components/shell/custom-trigger";
import { LogoIcon } from "@/features/admin/components/shell/logo";
import { navGroups } from "@/features/admin/components/shell/app-shared";

export function AppSidebar({ pathname }: { pathname: string }) {
  return (
    <Sidebar
      className="*:data-[slot=sidebar-inner]:bg-background"
      collapsible="offcanvas"
      variant="sidebar"
    >
      <SidebarHeader className="flex h-(--app-header-height) flex-row items-center justify-between">
        <Button
          nativeButton={false}
          render={<Link href="/admin" />}
          variant="ghost"
        >
          <LogoIcon />
          <span className="font-semibold tracking-tight">Swith</span>
        </Button>
        <CustomTrigger place="sidebar" />
      </SidebarHeader>
      <SidebarContent>
        {navGroups.map((group) => (
          <SidebarGroup key={group.label}>
            <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
            <SidebarMenu>
              {group.items.map((item) => (
                <SidebarMenuItem key={item.path}>
                  <SidebarMenuButton
                    isActive={item.path === pathname}
                    render={<Link href={item.path} />}
                    tooltip={item.title}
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
      <SidebarRail />
    </Sidebar>
  );
}
