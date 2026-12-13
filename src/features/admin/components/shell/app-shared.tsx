import { ClipboardCheck } from "lucide-react";
import type { ReactNode } from "react";

export interface SidebarNavItem {
  title: string;
  path?: string;
  icon?: ReactNode;
  subItems?: SidebarNavItem[];
}

export interface SidebarNavGroup {
  label: string;
  items: SidebarNavItem[];
}

export const navGroups: SidebarNavGroup[] = [
  {
    label: "Verifikasi",
    items: [{ title: "Antrean pemasok", path: "/admin", icon: <ClipboardCheck /> }],
  },
];

export const navLinks: SidebarNavItem[] = navGroups.flatMap((group) => group.items);
