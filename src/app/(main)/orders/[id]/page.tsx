import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";

import { OrderDetailView } from "@/features/order/components/order-detail-view";
import { auth } from "@/lib/auth";
import { DomainError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { getOrderDetail } from "@/modules/order/order-lifecycle-service";

const orderIdSchema = z.uuid();

const OrderDetailContent = async ({
  params,
}: {
  params: Promise<{ id: string }>;
}) => {
  const { id: orderId } = await params;
  const parsedId = orderIdSchema.safeParse(orderId);

  if (!parsedId.success) {
    notFound();
  }

  const session = await auth.api.getSession({ headers: await headers() });

  if (session === null) {
    redirect(`/login?callbackUrl=${encodeURIComponent(`/orders/${orderId}`)}`);
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true },
  });

  if (user === null) {
    redirect(`/login?callbackUrl=${encodeURIComponent(`/orders/${orderId}`)}`);
  }

  let order;

  try {
    order = await getOrderDetail(
      { userId: session.user.id, role: user.role },
      parsedId.data,
    );
  } catch (error) {
    if (error instanceof DomainError && error.code === "NOT_FOUND") {
      notFound();
    }

    throw error;
  }

  const orderOwnership = await prisma.order.findUnique({
    where: { id: order.id },
    select: { requesterUserId: true },
  });

  return (
    <OrderDetailView
      initialOrder={order}
      viewerRole={user.role}
      isRequesterOwner={orderOwnership?.requesterUserId === session.user.id}
    />
  );
};

export default function OrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <div className="mx-auto w-full max-w-4xl px-4 pt-4 pb-28 md:px-6 md:pt-8 md:pb-12">
      <Suspense
        fallback={
          <div className="text-muted-foreground text-sm">
            Memuat detail pesanan...
          </div>
        }
      >
        <OrderDetailContent params={params} />
      </Suspense>
    </div>
  );
}
