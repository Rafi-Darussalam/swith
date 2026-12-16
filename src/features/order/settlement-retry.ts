import { timingSafeEqual } from "node:crypto";

import {
  triggerSandboxPayout,
  triggerSandboxRefund,
} from "@/features/order/payment-gateway";
import { prisma } from "@/lib/prisma";

const DEFAULT_BATCH_SIZE = 20;
const CLAIM_LEASE_MS = 5 * 60 * 1000;

interface LockedSettlementRow {
  id: string;
  order_id: string;
  settlement_type: "payout" | "refund";
  amount: bigint;
  status: "failed" | "processing";
  idempotency_key: string;
}

export const verifyInternalCronSecret = (secretHeader: string | null) => {
  const secret = process.env.CRON_SECRET;

  if (
    secret === undefined ||
    secret === "" ||
    secretHeader === null ||
    secretHeader === ""
  ) {
    return false;
  }

  const expectedBuffer = Buffer.from(secret, "utf8");
  const actualBuffer = Buffer.from(secretHeader, "utf8");

  if (expectedBuffer.length !== actualBuffer.length) {
    return false;
  }

  return timingSafeEqual(expectedBuffer, actualBuffer);
};

export const retryPendingSettlements = async (params?: {
  batchSize?: number;
  now?: Date;
}) => {
  const batchSize = params?.batchSize ?? DEFAULT_BATCH_SIZE;
  const now = params?.now ?? new Date();
  const staleLeaseCutoff = new Date(now.getTime() - CLAIM_LEASE_MS);

  const claimedRows = await prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<LockedSettlementRow[]>`
      SELECT id, order_id, settlement_type, amount, status, idempotency_key
      FROM escrow_settlements
      WHERE status = 'failed'
         OR (status = 'processing' AND updated_at <= ${staleLeaseCutoff})
      ORDER BY updated_at ASC
      LIMIT ${batchSize}
      FOR UPDATE SKIP LOCKED
    `;

    if (rows.length > 0) {
      await tx.escrowSettlement.updateMany({
        where: {
          id: { in: rows.map((row) => row.id) },
        },
        data: {
          status: "processing",
          updatedAt: now,
        },
      });
    }

    return rows;
  });

  let processedCount = 0;
  let succeededCount = 0;
  let failedCount = 0;

  for (const row of claimedRows) {
    processedCount += 1;

    try {
      const order = await prisma.order.findUnique({
        where: { id: row.order_id },
        select: { id: true, orderCode: true },
      });

      if (order === null) {
        failedCount += 1;
        continue;
      }

      const gatewayInput = {
        orderId: order.id,
        orderCode: order.orderCode,
        amount: Number(row.amount),
        idempotencyKey: row.idempotency_key,
      };

      const result =
        row.settlement_type === "payout"
          ? triggerSandboxPayout(gatewayInput)
          : triggerSandboxRefund(gatewayInput);

      const settledAt = new Date();

      if (result.status === "succeeded") {
        const nextOrderStatus =
          row.settlement_type === "payout" ? "completed" : "refunded";

        await prisma.$transaction([
          prisma.escrowSettlement.update({
            where: { id: row.id },
            data: {
              status: "succeeded",
              providerReferenceId: result.providerReferenceId,
              settledAt,
            },
          }),
          prisma.order.update({
            where: { id: order.id },
            data: {
              status: nextOrderStatus,
              ...(nextOrderStatus === "completed"
                ? { completedAt: settledAt }
                : {}),
            },
          }),
        ]);

        succeededCount += 1;
      } else {
        await prisma.escrowSettlement.update({
          where: { id: row.id },
          data: {
            status: result.status,
            providerReferenceId: result.providerReferenceId,
            lastErrorCode: result.errorCode ?? null,
            retryCount: { increment: 1 },
          },
        });

        failedCount += 1;
      }
    } catch {
      failedCount += 1;
    }
  }

  return {
    processedCount,
    succeededCount,
    failedCount,
  };
};
