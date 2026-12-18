import type { Metadata } from "next";
import { Suspense } from "react";

import { Dashboard } from "@/features/admin/components/dashboard/dashboard";
import { DashboardSkeleton } from "@/features/admin/components/dashboard/dashboard-skeleton";
import { adminDashboardService } from "@/modules/admin/admin-dashboard-service";
import { requireAdminSession } from "@/modules/admin/admin-session";

export const metadata: Metadata = { title: "Dashboard" };

const DashboardContent = async () => {
  const { actor } = await requireAdminSession("/admin");
  const summary = await adminDashboardService.getSummary(actor);

  return <Dashboard summary={summary} />;
};

const AdminPage = () => (
  <Suspense fallback={<DashboardSkeleton />}>
    <DashboardContent />
  </Suspense>
);

export default AdminPage;
