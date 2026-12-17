"use server";

import { revalidatePath } from "next/cache";

import { executeSafeAction } from "@/lib/safe-action";
import {
  createFreeRequestSchema,
  createOrderSchema,
} from "@/shared/schemas/listing-transactions";
import type {
  CreateFreeRequestInput,
  CreateOrderInput,
} from "@/shared/schemas/listing-transactions";

import { listingTransactionService } from "./listing-transaction-service";

export const createOrderAction = async (input: CreateOrderInput) => {
  const result = await executeSafeAction(
    {
      actionName: "createOrder",
      roles: ["peminta"],
      schema: createOrderSchema,
      handler: async ({ actor, input: validInput }) =>
        await listingTransactionService.createOrder(actor, validInput),
    },
    input,
  );

  if (result.ok) {
    revalidatePath("/listings");
    revalidatePath("/listings/" + input.listingId);
  }

  return result;
};

export const createFreeRequestAction = async (
  input: CreateFreeRequestInput,
) => {
  const result = await executeSafeAction(
    {
      actionName: "createFreeRequest",
      roles: ["peminta"],
      schema: createFreeRequestSchema,
      handler: async ({ actor, input: validInput, requestId }) =>
        await listingTransactionService.createFreeRequest(
          actor,
          validInput,
          requestId,
        ),
    },
    input,
  );

  if (result.ok) {
    revalidatePath("/listings");
    revalidatePath("/listings/" + input.listingId);
  }

  return result;
};
