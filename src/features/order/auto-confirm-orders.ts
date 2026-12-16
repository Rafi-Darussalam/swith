import { timingSafeEqual } from "node:crypto";

import {
  OrderStatus,
  SettlementStatus,
  SettlementTrigger,
  SettlementType,
} from "@/generated/prisma/enums";
import { prisma } from "@/lib/prisma";

const DEFAULT_BATCH_SIZE = 50;
const AUTO_CONFIRM_DAYS = 7;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

const triggerSandboxPayout = (input: {
  orderId: string;
  orderCode: string;
  amount: number;
  idempotencyKey: string;
}) => ({
  status: "succeeded" as "succeeded" | "processing" | "failed",
  providerReferenceId: `sbx_payout_${input.orderCode}_${input.orderId.slice(0, 8)}`,
  errorCode: undefined as string | undefined,
});

export const calculateAutoConfirmDeadline = (paidAt: Date) =>
  new Date(paidAt.getTime() + AUTO_CONFIRM_DAYS * MS_PER_DAY);

export const isOrderEligibleForAutoConfirm = (params: {
  status: OrderStatus;
  paidAt: Date | null;
  hasDispute: boolean;
  settlementStatus: SettlementStatus | null;
  now: Date;
}) => {
  if (params.status !== OrderStatus.paid || params.paidAt === null) {
    return false;
  }

  if (params.hasDispute) {
    return false;
  }

  if (
    params.settlementStatus !== null &&
    params.settlementStatus !== SettlementStatus.failed
  ) {
    return false;
  }

  return calculateAutoConfirmDeadline(params.paidAt) <= params.now;
};

export const verifyCronSecret = (authorizationHeader: string | null) => {
  const secret = process.env.CRON_SECRET;

  if (
    secret === undefined ||
    secret === "" ||
    authorizationHeader === null ||
    !authorizationHeader.startsWith("Bearer ")
  ) {
    return false;
  }

  const token = authorizationHeader.slice("Bearer ".length);
  const expectedBuffer = Buffer.from(secret, "utf8");
  const actualBuffer = Buffer.from(token, "utf8");

  if (expectedBuffer.length !== actualBuffer.length) {
    return false;
  }

  return timingSafeEqual(expectedBuffer, actualBuffer);
};

export const runAutoConfirmOrders = async (params?: {
  now?: Date;
  batchSize?: number;
}) => {
  const now = params?.now ?? new Date();
  const batchSize = params?.batchSize ?? DEFAULT_BATCH_SIZE;
  const cutoffPaidAt = new Date(now.getTime() - AUTO_CONFIRM_DAYS * MS_PER_DAY);

  const eligibleOrders = await prisma.order.findMany({
    where: {
      status: OrderStatus.paid,
      paidAt: { lte: cutoffPaidAt },
      dispute: null,
      OR: [
        { escrowSettlement: null },
        { escrowSettlement: { status: SettlementStatus.failed } },
      ],
    },
    orderBy: [{ paidAt: "asc" }, { id: "asc" }],
    take: batchSize,
    select: {
      id: true,
    },
  });

  let processedCount = 0;
  let completedCount = 0;
  let failedCount = 0;

  for (const candidate of eligibleOrders) {
    const settlement = await prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { id: candidate.id },
        select: {
          id: true,
          orderCode: true,
          status: true,
          paidAt: true,
          totalAmount: true,
          dispute: { select: { id: true } },
          escrowSettlement: {
            select: {
              id: true,
              status: true,
              idempotencyKey: true,
            },
          },
        },
      });

      if (
        order === null ||
        !isOrderEligibleForAutoConfirm({
          status: order.status,
          paidAt: order.paidAt,
          hasDispute: order.dispute !== null,
          settlementStatus: order.escrowSettlement?.status ?? null,
          now,
        })
      ) {
        return null;
      }

      if (order.escrowSettlement !== null) {
        return {
          orderId: order.id,
          orderCode: order.orderCode,
          amount: Number(order.totalAmount),
          settlementId: order.escrowSettlement.id,
          idempotencyKey: order.escrowSettlement.idempotencyKey,
        };
      }

      const idempotencyKey = `payout:${order.id}`;

      const created = await tx.escrowSettlement.create({
        data: {
          orderId: order.id,
          settlementType: SettlementType.payout,
          triggerSource: SettlementTrigger.auto_confirm,
          amount: order.totalAmount,
          status: SettlementStatus.pending,
          idempotencyKey,
        },
        select: {
          id: true,
          idempotencyKey: true,
        },
      });

      return {
        orderId: order.id,
        orderCode: order.orderCode,
        amount: Number(order.totalAmount),
        settlementId: created.id,
        idempotencyKey: created.idempotencyKey,
      };
    });

    if (settlement === null) {
      continue;
    }

    processedCount += 1;

    const payoutResult = triggerSandboxPayout({
      orderId: settlement.orderId,
      orderCode: settlement.orderCode,
      amount: settlement.amount,
      idempotencyKey: settlement.idempotencyKey,
    });

    const settledAt = new Date();

    if (payoutResult.status === "succeeded") {
      await prisma.$transaction([
        prisma.escrowSettlement.update({
          where: { id: settlement.settlementId },
          data: {
            status: SettlementStatus.succeeded,
            providerReferenceId: payoutResult.providerReferenceId,
            settledAt,
          },
        }),
        prisma.order.update({
          where: { id: settlement.orderId },
          data: {
            status: OrderStatus.completed,
            completedAt: settledAt,
          },
        }),
      ]);

      completedCount += 1;
    } else {
      await prisma.escrowSettlement.update({
        where: { id: settlement.settlementId },
        data: {
          status:
            payoutResult.status === "processing"
              ? SettlementStatus.processing
              : SettlementStatus.failed,
          providerReferenceId: payoutResult.providerReferenceId,
          lastErrorCode: payoutResult.errorCode ?? null,
        },
      });

      failedCount += 1;
    }
  }

  return {
    processedCount,
    completedCount,
    failedCount,
  };
};
