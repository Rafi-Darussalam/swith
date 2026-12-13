import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { Dashboard } from "@/features/admin/components/dashboard/dashboard";
import { AppShell } from "@/features/admin/components/shell/app-shell";
import { auth } from "@/lib/auth";

export default async function AdminDashboardPage() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) {
    redirect("/login?callbackUrl=%2Fadmin");
  }

  if (session.user.role !== "admin") {
    redirect("/profile");
  }

  const name =
    session.user.name.trim() || session.user.email.split("@")[0] || "Admin";

  return (
    <AppShell user={{ name, email: session.user.email }}>
      <div className="mb-5 flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
        <p className="text-muted-foreground text-sm">
          Ringkasan analitik Swith.
        </p>
      </div>
      <div className="mb-4 rounded-lg border border-dashed px-4 py-3 text-sm text-muted-foreground">
        Data di bawah masih berupa data contoh dari template dashboard, belum
        terhubung ke database atau layanan analitik.
      </div>
      <Dashboard />
    </AppShell>
  );
}
