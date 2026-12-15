"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { executeSafeAction } from "@/lib/safe-action";
import type { ActionResult } from "@/lib/errors";
import { createFreeRequestSchema } from "@/shared/schemas/free-request";

import { freeRequestService } from "./free-request-prisma-adapter";
import type { FreeRequestOutput } from "./free-request-service";

type CreateFreeRequestActionInput = z.input<typeof createFreeRequestSchema>;

export const createFreeRequestAction = async (
  input: CreateFreeRequestActionInput,
): Promise<ActionResult<FreeRequestOutput>> => {
  const result: ActionResult<FreeRequestOutput> = await executeSafeAction(
    {
      actionName: "createFreeRequest",
      roles: ["peminta"],
      schema: createFreeRequestSchema,
      handler: async ({ actor, input: validInput, requestId }) =>
        await freeRequestService.createFreeRequest(
          actor,
          validInput,
          requestId,
        ),
    },
    input,
  );

  if (result.ok) {
    revalidatePath("/free-requests");
    revalidatePath(`/listings/${result.data.listingId}`);
  }

  // TanStack Query is browser-owned: the calling mutation's onSuccess must
  // invalidate ["listings", result.data.listingId, "my-request-status"].
  // This action revalidates only the corresponding Next.js RSC paths.
  return result;
};
