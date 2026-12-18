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

const ADMIN_VERIFICATION_RATE_LIMIT = {
  limit: 30,
  windowSeconds: 600,
} as const;

export const decideSupplierVerificationAction = async (
  input: DecideSupplierVerificationInput,
) => {
  const result = await executeSafeAction(
    {
      actionName: "decideSupplierVerification",
      roles: ["admin"],
      rateLimit: ADMIN_VERIFICATION_RATE_LIMIT,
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
    revalidatePath("/admin");
    revalidatePath("/admin/verifications");
    revalidatePath(`/admin/verifications/${result.data.submissionId}`);
    revalidatePath("/profile");
    revalidatePath("/supplier/verification-status");
  }

  return result;
};
