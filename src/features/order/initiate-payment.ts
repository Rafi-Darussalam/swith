import { z } from "zod";

import { OrderDomainError } from "@/features/order/create-order";
import { createSandboxPaymentSession } from "@/features/order/payment-gateway";
import { prisma } from "@/lib/prisma";

export const initiatePaymentInputSchema = z.object({
  orderId: z.uuid(),
});

export interface InitiatePaymentOutput {
  orderId: string;
  paymentTransactionId: string;
  checkoutUrl: string;
}

export const initiateOrderPayment = async (params: {
  requesterUserId: string;
  orderId: string;
}) => {
  const { requesterUserId, orderId } = params;

  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: {
      id: true,
      orderCode: true,
      requesterUserId: true,
      status: true,
      totalAmount: true,
      paymentExpiresAt: true,
    },
  });

  if (order === null || order.requesterUserId !== requesterUserId) {
    throw new OrderDomainError("NOT_FOUND", 404, "Pesanan tidak ditemukan.");
  }

  const now = new Date();

  if (order.status !== "pending_payment" || order.paymentExpiresAt <= now) {
    throw new OrderDomainError(
      "INVALID_STATE_TRANSITION",
      409,
      "Pesanan tidak dalam status menunggu pembayaran atau sudah kedaluwarsa.",
    );
  }

  const idempotencyKey = `pay:${order.id}`;

  const existingTx = await prisma.paymentTransaction.findUnique({
    where: { idempotencyKey },
    select: {
      id: true,
      checkoutUrl: true,
    },
  });

  if (existingTx !== null && existingTx.checkoutUrl !== null) {
    return {
      orderId: order.id,
      paymentTransactionId: existingTx.id,
      checkoutUrl: existingTx.checkoutUrl,
    } satisfies InitiatePaymentOutput;
  }

  const session = createSandboxPaymentSession({
    orderId: order.id,
    orderCode: order.orderCode,
    amount: Number(order.totalAmount),
    idempotencyKey,
  });

  const paymentTx = await prisma.paymentTransaction.create({
    data: {
      orderId: order.id,
      provider: session.provider,
      providerReferenceId: session.providerReferenceId,
      idempotencyKey,
      amount: order.totalAmount,
      status: "initiated",
      checkoutUrl: session.checkoutUrl,
    },
    select: {
      id: true,
      checkoutUrl: true,
    },
  });

  return {
    orderId: order.id,
    paymentTransactionId: paymentTx.id,
    checkoutUrl: paymentTx.checkoutUrl ?? session.checkoutUrl,
  } satisfies InitiatePaymentOutput;
};
