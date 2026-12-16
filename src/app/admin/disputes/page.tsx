import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { AdminDisputesView } from "@/features/order/components/admin-disputes-view";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { listAdminDisputes } from "@/modules/order/dispute-service";

const AdminDisputesContent = async () => {
  const session = await auth.api.getSession({ headers: await headers() });

  if (session === null) {
    redirect("/login?callbackUrl=%2Fadmin%2Fdisputes");
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true },
  });

  if (user === null || user.role !== "admin") {
    redirect("/profile");
  }

  const result = await listAdminDisputes(
    { userId: session.user.id, role: user.role },
    { page: 1, limit: 30, pendingOnly: false },
  );

  return <AdminDisputesView disputes={result.data} />;
};

export default function AdminDisputesPage() {
  return (
    <Suspense
      fallback={
        <div className="text-muted-foreground p-6 text-sm">
          Memuat daftar sengketa pesanan...
        </div>
      }
    >
      <AdminDisputesContent />
    </Suspense>
  );
}
