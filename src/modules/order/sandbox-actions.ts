"use server";

import { randomUUID } from "node:crypto";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import type { ActionResult } from "@/lib/errors";
import { DomainError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { executeSafeAction } from "@/lib/safe-action";

import { resolvePaymentAdapterName } from "./payment-config";
import { processPaymentWebhook } from "./webhook-service";

const simulateSandboxCheckoutSchema = z.strictObject({
  orderId: z.uuid("ID pesanan tidak valid."),
  eventType: z.enum(["payment.succeeded", "payment.failed", "payment.expired"]),
  sessionRef: z.string().trim().min(1).max(128).optional(),
});

export type SimulateSandboxCheckoutInput = z.infer<
  typeof simulateSandboxCheckoutSchema
>;

export interface SimulateSandboxCheckoutOutput {
  orderId: string;
  eventType: "payment.succeeded" | "payment.failed" | "payment.expired";
  redirectUrl: string;
}

export const simulateSandboxCheckoutPaymentAction = async (
  input: SimulateSandboxCheckoutInput,
): Promise<ActionResult<SimulateSandboxCheckoutOutput>> => {
  const result = await executeSafeAction(
    {
      actionName: "simulateSandboxCheckoutPayment",
      roles: ["peminta"],
      schema: simulateSandboxCheckoutSchema,
      handler: async ({ actor, input: validInput, requestId }) => {
        if (resolvePaymentAdapterName() !== "sandbox") {
          throw new DomainError({
            code: "FORBIDDEN",
            httpStatus: 403,
            safeMessage:
              "Simulasi checkout sandbox hanya tersedia pada mode sandbox.",
          });
        }

        const order = await prisma.order.findUnique({
          where: { id: validInput.orderId },
          select: {
            id: true,
            orderCode: true,
            requesterUserId: true,
            totalAmount: true,
            paymentTransactions: {
              orderBy: { createdAt: "desc" },
              select: {
                id: true,
                referenceId: true,
                providerReferenceId: true,
                paymentSessionId: true,
                paymentRequestId: true,
                status: true,
              },
            },
          },
        });

        if (order === null || order.requesterUserId !== actor.userId) {
          throw new DomainError({
            code: "NOT_FOUND",
            httpStatus: 404,
            safeMessage: "Pesanan tidak ditemukan.",
          });
        }

        const matchedTx =
          (validInput.sessionRef !== undefined
            ? order.paymentTransactions.find(
                (txRow) =>
                  txRow.paymentSessionId === validInput.sessionRef ||
                  txRow.providerReferenceId === validInput.sessionRef,
              )
            : undefined) ??
          order.paymentTransactions.find(
            (txRow) => txRow.status === "initiated",
          ) ??
          order.paymentTransactions.at(0);

        if (matchedTx === undefined) {
          throw new DomainError({
            code: "INVALID_STATE_TRANSITION",
            httpStatus: 409,
            safeMessage:
              "Sesi pembayaran sandbox belum tersedia untuk pesanan ini.",
          });
        }

        const providerRef =
          matchedTx.providerReferenceId ??
          matchedTx.paymentSessionId ??
          validInput.sessionRef ??
          matchedTx.referenceId ??
          `sbx_${order.orderCode}`;

        const payload = {
          provider: "sandbox" as const,
          providerEventId: `sbx_evt_${randomUUID()}`,
          eventType: validInput.eventType,
          orderId: order.id,
          orderCode: order.orderCode,
          ...(matchedTx.referenceId !== null
            ? { referenceId: matchedTx.referenceId }
            : {}),
          paymentSessionId: matchedTx.paymentSessionId ?? providerRef,
          paymentRequestId: matchedTx.paymentRequestId ?? undefined,
          providerReferenceId: providerRef,
          currency: "IDR",
          amount: Number(order.totalAmount),
        };

        await processPaymentWebhook(
          {
            rawBody: JSON.stringify(payload),
            payload,
          },
          { requestId },
        );

        return {
          orderId: order.id,
          eventType: validInput.eventType,
          redirectUrl: `/orders/${order.id}?payment=return`,
        };
      },
    },
    input,
  );

  if (result.ok) {
    revalidatePath("/orders");
    revalidatePath(`/orders/${input.orderId}`);
    revalidatePath("/supplier/orders");
  }

  return result;
};
