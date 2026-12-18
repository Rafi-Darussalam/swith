"use server";

import { revalidatePath } from "next/cache";

import { executeSafeAction } from "@/lib/safe-action";
import {
  decideSupplierVerificationSchema,
  requesterProfileSchema,
  supplierProfileSchema,
} from "@/shared/schemas/profile";
import type {
  DecideSupplierVerificationInput,
  RequesterProfileInput,
  SupplierProfileInput,
} from "@/shared/schemas/profile";

import { profileService } from "./profile-service";
import { verificationService } from "./verification-service";

export const submitSupplierProfileAction = async (
  input: SupplierProfileInput,
) => {
  const result = await executeSafeAction(
    {
      actionName: "submitSupplierProfile",
      roles: ["pemasok"],
      schema: supplierProfileSchema,
      handler: async ({ actor, input: validInput, requestId }) =>
        await profileService.submitSupplierProfile(
          actor,
          validInput,
          requestId,
        ),
    },
    input,
  );

  if (result.ok) {
    revalidatePath("/profile");
    revalidatePath("/supplier/verification-status");
    revalidatePath("/admin/verifications");
  }

  return result;
};

export const updateRequesterProfileAction = async (
  input: RequesterProfileInput,
) => {
  const result = await executeSafeAction(
    {
      actionName: "updateRequesterProfile",
      roles: ["peminta"],
      schema: requesterProfileSchema,
      handler: async ({ actor, input: validInput, requestId }) =>
        await profileService.saveRequesterProfile(actor, validInput, requestId),
    },
    input,
  );

  if (result.ok) {
    revalidatePath("/profile");
  }

  return result;
};

export const decideSupplierVerificationAction = async (
  input: DecideSupplierVerificationInput,
) => {
  const result = await executeSafeAction(
    {
      actionName: "decideSupplierVerification",
      roles: ["admin"],
      schema: decideSupplierVerificationSchema,
      handler: async ({ actor, input: validInput, requestId }) =>
        await verificationService.decideSupplierVerification(
          actor,
          validInput,
          requestId,
        ),
    },
    input,
  );

  if (result.ok) {
    revalidatePath("/admin/verifications");
    revalidatePath("/profile");
    revalidatePath("/supplier/verification-status");
  }

  return result;
};
