"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";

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

import { navGroups } from "./app-shared";
import { CustomTrigger } from "./custom-trigger";

export const AppSidebar = () => {
  const pathname = usePathname();

  return (
    <Sidebar className="*:data-[slot=sidebar-inner]:bg-background" collapsible="offcanvas" variant="sidebar">
      <SidebarHeader className="h-14 flex-row items-center justify-between border-b px-4">
        <Link href="/admin" aria-label="Swith Admin" className="inline-flex items-center">
          <Image src="/logo/02-swith-logo-horizontal.svg" alt="Swith" width={460} height={150} priority className="h-7 w-auto" />
          <span className="text-muted-foreground ml-2 border-l pl-2 text-xs">Admin</span>
        </Link>
        <CustomTrigger place="sidebar" />
      </SidebarHeader>
      <SidebarContent>
        {navGroups.map((group) => (
          <SidebarGroup key={group.label}>
            <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
            <SidebarMenu>
              {group.items.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton isActive={item.path === pathname || (item.path === "/admin" && pathname.startsWith("/admin/verifications"))} tooltip={item.title} render={<a aria-label={item.title} href={item.path} />}>
                    {item.icon}<span>{item.title}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroup>
        ))}
      </SidebarContent>
      <SidebarFooter className="border-t p-4">
        <Link href="/" className="text-muted-foreground rounded-lg px-3 py-2 text-sm hover:bg-muted hover:text-foreground">Kembali ke marketplace</Link>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
};
