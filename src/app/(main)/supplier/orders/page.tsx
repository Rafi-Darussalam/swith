import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { SupplierOrdersView } from "@/features/order/components/supplier-orders-view";
import type { OrderStatus } from "@/generated/prisma/enums";
import { auth } from "@/lib/auth";
import { DomainError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { listSupplierIncomingOrders } from "@/modules/order/order-lifecycle-service";
import type { OrderLifecycleActor } from "@/modules/order/order-lifecycle-service";
import { listOrdersQuerySchema } from "@/modules/order/order-schema";

const SUPPLIER_ORDERS_PAGE_LIMIT = 10;

interface SupplierOrdersPageProps {
  searchParams: Promise<{ page?: string; status?: string }>;
}

const SupplierOrdersFallback = () => (
  <div className="space-y-6">
    <div className="flex items-center justify-between gap-3">
      <div className="space-y-2">
        <Skeleton className="h-7 w-48" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <Skeleton className="h-5 w-32" />
    </div>
    <Skeleton className="h-10 w-full" />
    <div className="grid gap-4">
      <Skeleton className="h-44 w-full rounded-xl" />
      <Skeleton className="h-44 w-full rounded-xl" />
      <Skeleton className="h-44 w-full rounded-xl" />
    </div>
  </div>
);

const loadSupplierOrders = async (
  actor: OrderLifecycleActor,
  query: { page: number; limit: number; status?: OrderStatus },
) => {
  try {
    return await listSupplierIncomingOrders(actor, query);
  } catch (error) {
    if (error instanceof DomainError && error.code === "SUPPLIER_UNVERIFIED") {
      redirect("/profile");
    }

    throw error;
  }
};

const SupplierOrdersContent = async ({
  searchParams,
}: SupplierOrdersPageProps) => {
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

  const rawSearchParams = await searchParams;
  const parsedQuery = listOrdersQuerySchema.safeParse({
    page: rawSearchParams.page ?? 1,
    limit: SUPPLIER_ORDERS_PAGE_LIMIT,
    ...(rawSearchParams.status !== undefined && rawSearchParams.status !== ""
      ? { status: rawSearchParams.status }
      : {}),
  });

  const query = parsedQuery.success
    ? parsedQuery.data
    : {
        page: 1,
        limit: SUPPLIER_ORDERS_PAGE_LIMIT,
        status: undefined,
      };

  const result = await loadSupplierOrders(
    {
      userId: session.user.id,
      role: user.role,
    },
    query,
  );

  return (
    <SupplierOrdersView
      orders={result.data}
      meta={result.meta}
      activeStatus={query.status}
    />
  );
};

export default function SupplierOrdersPage({
  searchParams,
}: SupplierOrdersPageProps) {
  return (
    <div className="mx-auto w-full max-w-5xl px-4 pt-4 pb-28 md:px-6 md:pt-8 md:pb-12">
      <Suspense fallback={<SupplierOrdersFallback />}>
        <SupplierOrdersContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
