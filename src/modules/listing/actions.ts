"use server";

import { revalidatePath } from "next/cache";

import { executeSafeAction } from "@/lib/safe-action";
import { createListingSchema } from "@/shared/schemas/listing";
import type { CreateListingInput } from "@/shared/schemas/listing";

import { listingService } from "./listing-service";

export const createListingAction = async (input: CreateListingInput) => {
  const result = await executeSafeAction(
    {
      actionName: "createListing",
      roles: ["pemasok"],
      schema: createListingSchema,
      handler: async ({ actor, input: validInput, requestId }) =>
        await listingService.createListing(actor, validInput, requestId),
    },
    input
  );

  if (result.ok) {
    revalidatePath("/listings");
    revalidatePath("/supplier/listings");
  }

  return result;
};
