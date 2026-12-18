"use server";

import { revalidatePath } from "next/cache";

import { executeSafeAction } from "@/lib/safe-action";
import { createOrderSchema } from "@/shared/schemas/order";
import type { CreateOrderInput } from "@/shared/schemas/order";

import { listingOrderService } from "./listing-order-service";

export const createOrderAction = async (input: CreateOrderInput) => {
  const result = await executeSafeAction(
    {
      actionName: "createOrder",
      roles: ["peminta"],
      schema: createOrderSchema,
      handler: async ({ actor, input: validInput }) =>
        await listingOrderService.createOrder(actor, validInput),
    },
    input,
  );

  if (result.ok) {
    revalidatePath("/listings");
    revalidatePath("/listings/" + input.listingId);
  }

  return result;
};
