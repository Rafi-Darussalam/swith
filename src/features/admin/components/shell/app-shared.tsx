import {
  LayoutDashboardIcon,
  MousePointerClickIcon,
  FunnelIcon,
  RepeatIcon,
  GitBranchIcon,
  UsersIcon,
  ChartPieIcon,
  UserIcon,
  PlugIcon,
  SettingsIcon,
  ClipboardCheckIcon,
} from "lucide-react";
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
    label: "Explore",
    items: [
      {
        title: "Dashboard",
        path: "#/overview",
        icon: <LayoutDashboardIcon />,
      },
      {
        title: "Events",
        path: "#/events",
        icon: <MousePointerClickIcon />,
      },
      {
        title: "Funnels",
        path: "#/funnels",
        icon: <FunnelIcon />,
      },
      {
        title: "Retention",
        path: "#/retention",
        icon: <RepeatIcon />,
      },
      {
        title: "Flows",
        path: "#/flows",
        icon: <GitBranchIcon />,
      },
    ],
  },
  {
    label: "Audiences",
    items: [
      {
        title: "Segments",
        path: "#/segments",
        icon: <UsersIcon />,
      },
      {
        title: "Cohorts",
        path: "#/cohorts",
        icon: <ChartPieIcon />,
      },
      {
        title: "Profiles",
        path: "#/profiles",
        icon: <UserIcon />,
      },
    ],
  },
  {
    label: "Configure",
    items: [
      {
        title: "Integrations",
        path: "#/integrations",
        icon: <PlugIcon />,
      },
    ],
  },
  {
    label: "Administration",
    items: [
      {
        title: "Verifikasi Pemasok",
        path: "/admin/verifications",
        icon: <ClipboardCheckIcon />,
      },
      {
        title: "Settings",
        path: "#/settings",
        icon: <SettingsIcon />,
      },
    ],
  },
];

export const navLinks: SidebarNavItem[] = navGroups.flatMap((group) =>
  group.items.flatMap((item) => {
    const subItems = item.subItems ?? [];

    return subItems.length > 0 ? [item, ...subItems] : [item];
  })
);
