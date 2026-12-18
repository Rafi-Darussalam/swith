import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";

import { Skeleton } from "@/components/ui/skeleton";
import { SandboxCheckoutView } from "@/features/order/components/checkout/sandbox-checkout-view";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { resolvePaymentAdapterName } from "@/modules/order/payment-config";

const orderIdSchema = z.uuid();

const SandboxCheckoutContent = async ({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ref?: string }>;
}) => {
  if (resolvePaymentAdapterName() !== "sandbox") {
    notFound();
  }

  const { id: orderId } = await params;
  const parsedId = orderIdSchema.safeParse(orderId);

  if (!parsedId.success) {
    notFound();
  }

  const session = await auth.api.getSession({ headers: await headers() });

  if (session === null) {
    redirect(`/login?callbackUrl=${encodeURIComponent(`/orders/${orderId}`)}`);
  }

  const order = await prisma.order.findUnique({
    where: { id: parsedId.data },
    select: {
      id: true,
      orderCode: true,
      requesterUserId: true,
      listingTitleSnapshot: true,
      listingUnitSnapshot: true,
      quantity: true,
      totalAmount: true,
    },
  });

  if (order === null || order.requesterUserId !== session.user.id) {
    notFound();
  }

  const resolvedSearchParams = await searchParams;
  const sessionRef =
    typeof resolvedSearchParams.ref === "string" &&
    resolvedSearchParams.ref.trim() !== ""
      ? resolvedSearchParams.ref.trim()
      : null;

  return (
    <SandboxCheckoutView
      orderId={order.id}
      orderCode={order.orderCode}
      listingTitle={order.listingTitleSnapshot}
      quantity={order.quantity}
      listingUnit={order.listingUnitSnapshot}
      totalAmount={Number(order.totalAmount)}
      sessionRef={sessionRef}
    />
  );
};

export default function SandboxCheckoutPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ref?: string }>;
}) {
  return (
    <div className="mx-auto w-full max-w-4xl px-4 pt-6 pb-28 md:px-6 md:pt-10 md:pb-12">
      <Suspense fallback={<Skeleton className="mx-auto h-96 max-w-xl" />}>
        <SandboxCheckoutContent params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
