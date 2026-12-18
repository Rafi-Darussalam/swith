import type { Metadata } from "next";
import { Suspense } from "react";

import { AppShell } from "@/features/admin/components/shell/app-shell";
import { requireAdminSession } from "@/modules/admin/admin-session";

export const metadata: Metadata = {
  title: { default: "Swith Admin", template: "%s · Swith Admin" },
};

const AdminLayoutContent = async ({
  children,
}: {
  children: React.ReactNode;
}) => {
  const { identity } = await requireAdminSession("/admin");

  return <AppShell admin={identity}>{children}</AppShell>;
};

const AdminLayout = ({ children }: { children: React.ReactNode }) => (
  <Suspense fallback={null}>
    <AdminLayoutContent>{children}</AdminLayoutContent>
  </Suspense>
);

export default AdminLayout;
