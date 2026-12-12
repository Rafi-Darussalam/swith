"use server";

import { revalidatePath } from "next/cache";

import { decideVerificationSchema } from "@/features/verification/schemas";
import { decideSupplierVerification } from "@/features/verification/service";
import { createSafeAction } from "@/lib/safe-action";

export const decideSupplierVerificationAction = createSafeAction(
  {
    name: "verification.decideSupplierVerification",
    schema: decideVerificationSchema,
    roles: ["admin"],
  },
  async ({ user, input }) => {
    const result = await decideSupplierVerification(user.userId, input);
    revalidatePath("/admin/verifications");
    revalidatePath(`/admin/verifications/${input.submissionId}`);
    return result;
  }
);
