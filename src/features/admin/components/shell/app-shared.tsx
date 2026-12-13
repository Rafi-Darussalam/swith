import { LayoutDashboardIcon } from "lucide-react";
import type { ReactNode } from "react";

export interface SidebarNavItem {
  title: string;
  path: string;
  icon: ReactNode;
}

export interface SidebarNavGroup {
  label: string;
  items: SidebarNavItem[];
}

export const navGroups: SidebarNavGroup[] = [
  {
    label: "Workspace",
    items: [{ title: "Dashboard", path: "/admin", icon: <LayoutDashboardIcon /> }],
  },
];

export const navLinks = navGroups.flatMap((group) => group.items);
