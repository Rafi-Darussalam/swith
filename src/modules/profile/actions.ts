"use server";

import { revalidatePath } from "next/cache";

import type { ActionResult } from "@/lib/errors";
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
import type {
  SaveRequesterProfileOutput,
  SubmitSupplierProfileOutput,
} from "./profile-service";
import { verificationService } from "./verification-service";
import type { VerificationDecisionOutput } from "./verification-service";

export const submitSupplierProfileAction = async (
  input: SupplierProfileInput
): Promise<ActionResult<SubmitSupplierProfileOutput>> => {
  const result = await executeSafeAction(
    {
      actionName: "submitSupplierProfile",
      roles: ["pemasok"],
      schema: supplierProfileSchema,
      handler: async ({ actor, input: validInput, requestId }) =>
        await profileService.submitSupplierProfile(
          actor,
          validInput,
          requestId
        ),
    },
    input
  );

  if (result.ok) {
    revalidatePath("/profile");
    revalidatePath("/admin/verifications");
  }

  return result;
};

export const updateRequesterProfileAction = async (
  input: RequesterProfileInput
): Promise<ActionResult<SaveRequesterProfileOutput>> => {
  const result = await executeSafeAction(
    {
      actionName: "updateRequesterProfile",
      roles: ["peminta"],
      schema: requesterProfileSchema,
      handler: async ({ actor, input: validInput, requestId }) =>
        await profileService.saveRequesterProfile(
          actor,
          validInput,
          requestId
        ),
    },
    input
  );

  if (result.ok) {
    revalidatePath("/profile");
  }

  return result;
};

export const decideSupplierVerificationAction = async (
  input: DecideSupplierVerificationInput
): Promise<ActionResult<VerificationDecisionOutput>> => {
  const result = await executeSafeAction(
    {
      actionName: "decideSupplierVerification",
      roles: ["admin"],
      schema: decideSupplierVerificationSchema,
      handler: async ({ actor, input: validInput, requestId }) =>
        await verificationService.decideSupplierVerification(
          actor,
          validInput,
          requestId
        ),
    },
    input
  );

  if (result.ok) {
    revalidatePath("/admin/verifications");
    revalidatePath("/profile");
  }

  return result;
};
