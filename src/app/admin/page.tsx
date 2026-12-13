import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { AdminDashboard } from "@/features/admin/components/dashboard";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export default async function AdminPage() {
  const session = await auth.api.getSession({ headers: await headers() });

  if (session === null) {
    redirect("/login?callbackUrl=%2Fadmin");
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true },
  });

  if (user?.role !== "admin") {
    redirect("/listings");
  }

  return <AdminDashboard />;
}
