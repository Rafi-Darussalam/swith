"use server";

import { revalidatePath } from "next/cache";

import { executeSafeAction } from "@/lib/safe-action";
import {
  closeListingSchema,
  createListingSchema,
  updateListingSchema,
} from "@/shared/schemas/listing";
import type {
  CloseListingInput,
  CreateListingInput,
  UpdateListingInput,
} from "@/shared/schemas/listing";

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
    input,
  );

  if (result.ok) {
    revalidatePath("/listings");
    revalidatePath("/supplier/listings");
  }

  return result;
};

export const updateListingAction = async (input: UpdateListingInput) => {
  const result = await executeSafeAction(
    {
      actionName: "updateListing",
      roles: ["pemasok"],
      schema: updateListingSchema,
      handler: async ({ actor, input: validInput, requestId }) =>
        await listingService.updateListing(actor, validInput, requestId),
    },
    input,
  );

  if (result.ok) {
    revalidatePath("/listings");
    revalidatePath(`/listings/${result.data.id}`);
    revalidatePath("/supplier/listings");
    revalidatePath(`/supplier/listings/${result.data.id}/edit`);
  }

  return result;
};

export const closeListingAction = async (input: CloseListingInput) => {
  const result = await executeSafeAction(
    {
      actionName: "closeListing",
      roles: ["pemasok"],
      schema: closeListingSchema,
      handler: async ({ actor, input: validInput, requestId }) =>
        await listingService.closeListing(
          actor,
          validInput.listingId,
          requestId,
        ),
    },
    input,
  );

  if (result.ok) {
    revalidatePath("/listings");
    revalidatePath(`/listings/${result.data.id}`);
    revalidatePath("/supplier/listings");
  }

  return result;
};
