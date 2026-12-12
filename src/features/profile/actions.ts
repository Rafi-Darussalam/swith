"use server";

import { revalidatePath } from "next/cache";

import {
  requesterProfileSchema,
  supplierProfileSchema,
} from "@/features/profile/schemas";
import {
  saveRequesterProfile,
  submitSupplierProfile,
} from "@/features/profile/service";
import { createSafeAction } from "@/lib/safe-action";

export const submitSupplierProfileAction = createSafeAction(
  {
    name: "profile.submitSupplierProfile",
    schema: supplierProfileSchema,
    roles: ["pemasok"],
  },
  async ({ user, input }) => {
    const result = await submitSupplierProfile(user.userId, input);
    revalidatePath("/profile");
    revalidatePath("/admin/verifications");
    return result;
  }
);

export const updateRequesterProfileAction = createSafeAction(
  {
    name: "profile.updateRequesterProfile",
    schema: requesterProfileSchema,
    roles: ["peminta"],
  },
  async ({ user, input }) => {
    const result = await saveRequesterProfile(user.userId, input);
    revalidatePath("/profile");
    return result;
  }
);
