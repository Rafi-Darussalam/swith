"use server";

import { revalidatePath } from "next/cache";

import {
  closeListingSchema,
  createListingSchema,
  updateListingSchema,
} from "@/features/listing/schemas";
import {
  closeListing,
  createListing,
  updateListing,
} from "@/features/listing/service";
import { createSafeAction } from "@/lib/safe-action";

export const createListingAction = createSafeAction(
  {
    name: "listing.createListing",
    schema: createListingSchema,
    roles: ["pemasok"],
    requireVerifiedSupplier: true,
  },
  async ({ user, input }) => {
    const result = await createListing(user.userId, input);
    revalidatePath("/listings");
    revalidatePath("/supplier/listings");
    return result;
  }
);

export const updateListingAction = createSafeAction(
  {
    name: "listing.updateListing",
    schema: updateListingSchema,
    roles: ["pemasok"],
    requireVerifiedSupplier: true,
  },
  async ({ user, input }) => {
    const result = await updateListing(user.userId, input);
    revalidatePath("/listings");
    revalidatePath(`/listings/${input.listingId}`);
    revalidatePath("/supplier/listings");
    return result;
  }
);

export const closeListingAction = createSafeAction(
  {
    name: "listing.closeListing",
    schema: closeListingSchema,
    roles: ["pemasok"],
    requireVerifiedSupplier: true,
  },
  async ({ user, input }) => {
    const result = await closeListing(user.userId, input.listingId);
    revalidatePath("/listings");
    revalidatePath(`/listings/${input.listingId}`);
    revalidatePath("/supplier/listings");
    return result;
  }
);
