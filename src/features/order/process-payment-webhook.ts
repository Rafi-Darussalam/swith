import { createHash } from "node:crypto";
import { z } from "zod";

import { OrderDomainError } from "@/features/order/create-order";
import { prisma } from "@/lib/prisma";

const AUTO_CONFIRM_DAYS = 7;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export const paymentWebhookPayloadSchema = z
  .object({
    eventId: z.string().trim().min(1).max(128),
    eventType: z.enum([
      "payment.succeeded",
      "payment.failed",
      "payment.expired",
    ]),
    orderId: z.uuid(),
    providerReferenceId: z.string().trim().min(1).max(128),
    amount: z.number().int().min(0),
  })
  .strict();

export type PaymentWebhookPayload = z.infer<typeof paymentWebhookPayloadSchema>;

export const processPaymentWebhook = async (params: {
  rawBody: string;
  payload: PaymentWebhookPayload;
}) => {
  const { rawBody, payload } = params;
  const payloadSha256 = createHash("sha256")
    .update(rawBody, "utf8")
    .digest("hex");

  return await prisma.$transaction(async (tx) => {
    const existingEvent = await tx.webhookEvent.findUnique({
      where: {
        provider_providerEventId: {
          provider: "sandbox",
          providerEventId: payload.eventId,
        },
      },
      select: { id: true },
    });

    if (existingEvent !== null) {
      return { ok: true as const, idempotent: true };
    }

    await tx.webhookEvent.create({
      data: {
        provider: "sandbox",
        providerEventId: payload.eventId,
        eventType: payload.eventType,
        payloadSha256,
      },
    });

    const order = await tx.order.findUnique({
      where: { id: payload.orderId },
      select: {
        id: true,
        status: true,
        totalAmount: true,
      },
    });

    if (order === null) {
      throw new OrderDomainError("NOT_FOUND", 404, "Pesanan tidak ditemukan.");
    }

    if (BigInt(payload.amount) !== order.totalAmount) {
      throw new OrderDomainError(
        "VALIDATION_ERROR",
        400,
        "Nominal pembayaran tidak sesuai dengan total pesanan.",
      );
    }

    const matchingTx = await tx.paymentTransaction.findFirst({
      where: {
        orderId: order.id,
        providerReferenceId: payload.providerReferenceId,
      },
      select: { id: true },
    });

    if (matchingTx === null) {
      throw new OrderDomainError(
        "VALIDATION_ERROR",
        400,
        "Referensi transaksi provider tidak cocok dengan pesanan.",
      );
    }

    const now = new Date();

    if (payload.eventType === "payment.succeeded") {
      if (order.status === "pending_payment") {
        const autoConfirmAt = new Date(
          now.getTime() + AUTO_CONFIRM_DAYS * MS_PER_DAY,
        );

        await tx.order.update({
          where: { id: order.id },
          data: {
            status: "paid",
            paidAt: now,
            autoConfirmAt,
          },
        });

        await tx.paymentTransaction.updateMany({
          where: { orderId: order.id, status: "initiated" },
          data: { status: "paid", paidAt: now },
        });
      } else if (order.status === "cancelled") {
        await tx.paymentTransaction.updateMany({
          where: { orderId: order.id, status: "initiated" },
          data: { status: "late_paid", paidAt: now },
        });

        await tx.escrowSettlement.upsert({
          where: { orderId: order.id },
          create: {
            orderId: order.id,
            settlementType: "refund",
            triggerSource: "late_payment_refund",
            amount: order.totalAmount,
            status: "pending",
            idempotencyKey: `late-refund:${order.id}`,
          },
          update: {},
        });
      }
    } else {
      const nextTxStatus =
        payload.eventType === "payment.failed" ? "failed" : "expired";

      await tx.paymentTransaction.updateMany({
        where: { orderId: order.id, status: "initiated" },
        data: { status: nextTxStatus },
      });
    }

    return { ok: true as const, idempotent: false };
  });
};
