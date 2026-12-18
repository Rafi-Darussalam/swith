import { LayoutDashboardIcon, ScaleIcon, ShieldCheckIcon } from "lucide-react";
import type { ReactNode } from "react";

export interface SidebarNavItem {
  title: string;
  path: string;
  icon?: ReactNode;
}

export interface SidebarNavGroup {
  label: string;
  items: SidebarNavItem[];
}

export const ADMIN_ROOT_PATH = "/admin";

export const navGroups: SidebarNavGroup[] = [
  {
    label: "Ringkasan",
    items: [
      {
        title: "Dashboard",
        path: ADMIN_ROOT_PATH,
        icon: <LayoutDashboardIcon />,
      },
    ],
  },
  {
    label: "Manajemen Verifikasi",
    items: [
      {
        title: "Antrean Verifikasi",
        path: "/admin/verifications",
        icon: <ShieldCheckIcon />,
      },
    ],
  },
  {
    label: "Manajemen Transaksi",
    items: [
      {
        title: "Laporan Sengketa",
        path: "/admin/disputes",
        icon: <ScaleIcon />,
      },
    ],
  },
];

export const navLinks: SidebarNavItem[] = navGroups.flatMap(
  (group) => group.items,
);

export const isNavItemActive = (pathname: string, itemPath: string) => {
  if (itemPath === ADMIN_ROOT_PATH) {
    return pathname === ADMIN_ROOT_PATH;
  }

  return pathname === itemPath || pathname.startsWith(`${itemPath}/`);
};

export interface BreadcrumbEntry {
  title: string;
  path: string | null;
}

export const buildBreadcrumbs = (pathname: string): BreadcrumbEntry[] => {
  const section = navLinks.find(
    (item) =>
      item.path !== ADMIN_ROOT_PATH && isNavItemActive(pathname, item.path),
  );

  if (section === undefined) {
    return [{ title: "Dashboard", path: null }];
  }

  if (pathname === section.path) {
    return [{ title: section.title, path: null }];
  }

  return [
    { title: section.title, path: section.path },
    { title: "Detail", path: null },
  ];
};
