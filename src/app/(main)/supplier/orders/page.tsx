import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { SupplierOrdersView } from "@/features/order/components/supplier-orders-view";
import { auth } from "@/lib/auth";
import { DomainError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { listSupplierIncomingOrders } from "@/modules/order/order-lifecycle-service";
import type { OrderLifecycleActor } from "@/modules/order/order-lifecycle-service";

const loadSupplierOrders = async (actor: OrderLifecycleActor) => {
  try {
    return await listSupplierIncomingOrders(actor, { page: 1, limit: 30 });
  } catch (error) {
    if (error instanceof DomainError && error.code === "SUPPLIER_UNVERIFIED") {
      redirect("/profile");
    }

    throw error;
  }
};

const SupplierOrdersContent = async () => {
  const session = await auth.api.getSession({ headers: await headers() });

  if (session === null) {
    redirect("/login?callbackUrl=/supplier/orders");
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true },
  });

  if (user === null) {
    redirect("/login?callbackUrl=/supplier/orders");
  }

  if (user.role !== "pemasok") {
    redirect("/");
  }

  const result = await loadSupplierOrders({
    userId: session.user.id,
    role: user.role,
  });

  return <SupplierOrdersView orders={result.data} />;
};

export default function SupplierOrdersPage() {
  return (
    <div className="mx-auto w-full max-w-5xl px-4 pt-4 pb-28 md:px-6 md:pt-8 md:pb-12">
      <Suspense
        fallback={
          <div className="text-muted-foreground text-sm">
            Memuat daftar pesanan masuk...
          </div>
        }
      >
        <SupplierOrdersContent />
      </Suspense>
    </div>
  );
}
