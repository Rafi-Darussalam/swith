import { NotificationInboxConnected } from "@/features/notification/components/notification-inbox-connected";

import { AppBreadcrumb } from "./app-breadcrumb";
import { CustomTrigger } from "./custom-trigger";
import { NavUser } from "./nav-user";
import type { AdminIdentity } from "./nav-user";

export const AppHeader = ({ admin }: { admin: AdminIdentity }) => (
  <header className="bg-white sticky top-0 z-50 flex h-(--app-header-height) w-full shrink-0 items-center justify-between gap-2 border-b px-4 md:px-6">
    <div className="relative flex items-center gap-3">
      <CustomTrigger place="navbar" />
      <AppBreadcrumb />
    </div>
    <div className="flex items-center gap-2">
      <NotificationInboxConnected />
      <NavUser admin={admin} />
    </div>
  </header>
);
