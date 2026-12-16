"use server";

import { revalidatePath } from "next/cache";

import type { ActionResult } from "@/lib/errors";
import { executeSafeAction } from "@/lib/safe-action";

import { createOrderInputSchema } from "./order-schema";
import type { CreateOrderInput, CreateOrderOutput } from "./order-schema";
import { orderService } from "./order-service";

export const createOrderAction = async (
  input: CreateOrderInput,
): Promise<ActionResult<CreateOrderOutput>> => {
  const result = await executeSafeAction(
    {
      actionName: "createOrder",
      roles: ["peminta"],
      schema: createOrderInputSchema,
      handler: async ({ actor, input: validInput, requestId }) =>
        await orderService.createOrder(actor, validInput, { requestId }),
    },
    input,
  );

  if (result.ok) {
    revalidatePath("/orders");
    revalidatePath(`/listings/${input.listingId}`);
  }

  return result;
};
