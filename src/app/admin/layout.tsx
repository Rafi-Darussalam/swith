import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { AppShell } from "@/features/admin/components/shell/app-shell";
import { auth } from "@/lib/auth";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session) {
    redirect("/login?callbackUrl=%2Fadmin");
  }

  if (session.user.role !== "admin") {
    redirect("/profile");
  }

  return <AppShell pathname="#/overview">{children}</AppShell>;
}
