import { z } from "zod";

import { OrderDomainError } from "@/features/order/create-order";
import { triggerSandboxPayout } from "@/features/order/payment-gateway";
import { prisma } from "@/lib/prisma";

export const confirmOrderReceiptInputSchema = z.object({
  orderId: z.uuid(),
});

export interface ConfirmOrderReceiptOutput {
  orderId: string;
  status: "completed" | "paid";
  settlementStatus: "succeeded" | "processing" | "failed";
}

export const confirmOrderReceipt = async (params: {
  requesterUserId: string;
  orderId: string;
}) => {
  const { requesterUserId, orderId } = params;

  const settlement = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM orders WHERE id = ${orderId}::uuid FOR UPDATE`;

    const order = await tx.order.findUnique({
      where: { id: orderId },
      select: {
        id: true,
        orderCode: true,
        requesterUserId: true,
        status: true,
        totalAmount: true,
        dispute: { select: { id: true } },
        escrowSettlement: {
          select: {
            id: true,
            settlementType: true,
            status: true,
            idempotencyKey: true,
          },
        },
      },
    });

    if (order === null || order.requesterUserId !== requesterUserId) {
      throw new OrderDomainError("NOT_FOUND", 404, "Pesanan tidak ditemukan.");
    }

    if (order.status !== "paid") {
      throw new OrderDomainError(
        "INVALID_STATE_TRANSITION",
        409,
        "Konfirmasi penerimaan hanya dapat dilakukan untuk pesanan berstatus dibayar.",
      );
    }

    if (order.dispute !== null) {
      throw new OrderDomainError(
        "INVALID_STATE_TRANSITION",
        409,
        "Pesanan sedang dalam sengketa dan tidak dapat dikonfirmasi.",
      );
    }

    if (order.escrowSettlement !== null) {
      if (order.escrowSettlement.settlementType !== "payout") {
        throw new OrderDomainError(
          "INVALID_STATE_TRANSITION",
          409,
          "Pesanan memiliki proses refund dan tidak dapat dikonfirmasi untuk payout.",
        );
      }

      return {
        orderId: order.id,
        orderCode: order.orderCode,
        amount: Number(order.totalAmount),
        settlementId: order.escrowSettlement.id,
        idempotencyKey: order.escrowSettlement.idempotencyKey,
        existingStatus: order.escrowSettlement.status,
      };
    }

    const idempotencyKey = `payout:${order.id}`;
    const created = await tx.escrowSettlement.create({
      data: {
        orderId: order.id,
        settlementType: "payout",
        triggerSource: "manual_confirm",
        amount: order.totalAmount,
        status: "pending",
        idempotencyKey,
      },
      select: {
        id: true,
        idempotencyKey: true,
        status: true,
      },
    });

    return {
      orderId: order.id,
      orderCode: order.orderCode,
      amount: Number(order.totalAmount),
      settlementId: created.id,
      idempotencyKey: created.idempotencyKey,
      existingStatus: created.status,
    };
  });

  if (settlement.existingStatus === "succeeded") {
    return {
      orderId: settlement.orderId,
      status: "completed",
      settlementStatus: "succeeded",
    } satisfies ConfirmOrderReceiptOutput;
  }

  const payoutResult = triggerSandboxPayout({
    orderId: settlement.orderId,
    orderCode: settlement.orderCode,
    amount: settlement.amount,
    idempotencyKey: settlement.idempotencyKey,
  });

  const now = new Date();

  if (payoutResult.status === "succeeded") {
    await prisma.$transaction([
      prisma.escrowSettlement.update({
        where: { id: settlement.settlementId },
        data: {
          status: "succeeded",
          providerReferenceId: payoutResult.providerReferenceId,
          settledAt: now,
        },
      }),
      prisma.order.update({
        where: { id: settlement.orderId },
        data: {
          status: "completed",
          completedAt: now,
        },
      }),
    ]);

    return {
      orderId: settlement.orderId,
      status: "completed",
      settlementStatus: "succeeded",
    } satisfies ConfirmOrderReceiptOutput;
  }

  await prisma.escrowSettlement.update({
    where: { id: settlement.settlementId },
    data: {
      status: payoutResult.status,
      providerReferenceId: payoutResult.providerReferenceId,
      lastErrorCode: payoutResult.errorCode ?? null,
    },
  });

  return {
    orderId: settlement.orderId,
    status: "paid",
    settlementStatus: payoutResult.status,
  } satisfies ConfirmOrderReceiptOutput;
};
