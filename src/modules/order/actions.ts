"use server";

import { revalidatePath } from "next/cache";

import { executeSafeAction } from "@/lib/safe-action";
import { decideOrderDisputeSchema } from "@/shared/schemas/dispute";
import type { DecideOrderDisputeInput } from "@/shared/schemas/dispute";

import { disputeService } from "./dispute-service";

export const decideOrderDisputeAction = async (
  input: DecideOrderDisputeInput,
) => {
  const result = await executeSafeAction(
    {
      actionName: "decideOrderDispute",
      roles: ["admin"],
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
