import { HelpCircleIcon } from "lucide-react";

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
} from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";

import { navLinks } from "./app-shared";
import { CustomTrigger } from "./custom-trigger";
import { NotificationInboxConnected } from "@/features/notification/components/notification-inbox-connected";

import { NavUser } from "./nav-user";

export const AppHeader = ({ pathname }: { pathname?: string }) => {
  const activeItem = navLinks.find((item) => item.path === pathname);

  return (
    <header className="bg-background sticky top-0 z-50 flex h-(--app-header-height) w-full shrink-0 items-center justify-between gap-2 border-b px-4 md:px-6">
      <div className="flex items-center gap-3">
        <CustomTrigger place="navbar" />
      </div>
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbPage>{activeItem?.title}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>{" "}
      <div className="flex items-center gap-3">
        <Button size="icon-sm" variant="outline">
          <HelpCircleIcon />
        </Button>
        <NotificationInboxConnected />
        <Separator
          className="h-4 data-[orientation=vertical]:self-center"
          orientation="vertical"
        />
        <NavUser />
      </div>
    </header>
  );
};
