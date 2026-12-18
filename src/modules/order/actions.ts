"use server";

import { revalidatePath } from "next/cache";

import { executeSafeAction } from "@/lib/safe-action";
import {
  decideOrderDisputeSchema,
  retryDisputeSettlementSchema,
} from "@/shared/schemas/dispute";
import type {
  DecideOrderDisputeInput,
  RetryDisputeSettlementInput,
} from "@/shared/schemas/dispute";

import { disputeService } from "./dispute-service";

const ADMIN_DECISION_RATE_LIMIT = {
  limit: 30,
  windowSeconds: 600,
} as const;

const ADMIN_RETRY_RATE_LIMIT = {
  limit: 20,
  windowSeconds: 600,
} as const;

export const decideOrderDisputeAction = async (
  input: DecideOrderDisputeInput,
) => {
  const result = await executeSafeAction(
    {
      actionName: "decideOrderDispute",
      roles: ["admin"],
      rateLimit: ADMIN_DECISION_RATE_LIMIT,
      schema: decideOrderDisputeSchema,
      handler: async ({ actor, input: validInput, requestId }) =>
        await disputeService.decideOrderDispute(actor, validInput, requestId),
    },
    input,
  );

  if (result.ok) {
    revalidatePath("/admin");
    revalidatePath("/admin/disputes");
    revalidatePath(`/admin/disputes/${result.data.disputeId}`);
  }

  return result;
};

export const retryDisputeSettlementAction = async (
  input: RetryDisputeSettlementInput,
) => {
  const result = await executeSafeAction(
    {
      actionName: "retryDisputeSettlement",
      roles: ["admin"],
      rateLimit: ADMIN_RETRY_RATE_LIMIT,
      schema: retryDisputeSettlementSchema,
      handler: async ({ actor, input: validInput, requestId }) =>
        await disputeService.retryDisputeSettlement(
          actor,
          validInput,
          requestId,
        ),
    },
    input,
  );

  if (result.ok) {
    revalidatePath("/admin");
    revalidatePath("/admin/disputes");
    revalidatePath(`/admin/disputes/${result.data.disputeId}`);
  }

  return result;
};
