"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { executeSafeAction } from "@/lib/safe-action";
import type { ActionResult } from "@/lib/errors";
import {
  approveFreeRequestSchema,
  cancelFreeRequestApprovalSchema,
  cancelFreeRequestSchema,
  createFreeRequestSchema,
  rejectFreeRequestSchema,
} from "@/shared/schemas/free-request";

import { freeRequestService } from "./free-request-prisma-adapter";
import type {
  ApprovedFreeRequestOutput,
  CancelledFreeRequestApprovalOutput,
  RejectedFreeRequestOutput,
  RequesterCancelledFreeRequestOutput,
  FreeRequestOutput,
} from "./free-request-service";

type CancelFreeRequestActionInput = z.input<
  typeof cancelFreeRequestSchema
>;
type CreateFreeRequestActionInput = z.input<typeof createFreeRequestSchema>;
type ApproveFreeRequestActionInput = z.input<typeof approveFreeRequestSchema>;
type RejectFreeRequestActionInput = z.input<typeof rejectFreeRequestSchema>;
type CancelFreeRequestApprovalActionInput = z.input<
  typeof cancelFreeRequestApprovalSchema
>;

const revalidateFreeRequestViews = (listingId: string) => {
  // These are the existing App Router pages that read supplier listing data.
  // The supplier requests and public listing detail pages are not implemented
  // as App Router pages yet, so they are not invalidated here.
  revalidatePath("/supplier/listings");
  revalidatePath(`/supplier/listings/${listingId}/edit`);
};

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

export const approveFreeRequestAction = async (
  input: ApproveFreeRequestActionInput,
): Promise<ActionResult<ApprovedFreeRequestOutput>> => {
  const result: ActionResult<ApprovedFreeRequestOutput> =
    await executeSafeAction(
      {
        actionName: "approveFreeRequest",
        roles: ["pemasok"],
        schema: approveFreeRequestSchema,
        handler: async ({ actor, input: validInput, requestId }) =>
          await freeRequestService.approveFreeRequest(
            actor,
            validInput.freeRequestId,
            requestId,
          ),
      },
      input,
    );

  if (result.ok) {
    revalidateFreeRequestViews(result.data.listingId);
  }

  // Browser-owned TanStack Query state is not invalidated on the server.
  // The caller should invalidate ["listings", listingId, "my-request-status"].
  return result;
};

export const rejectFreeRequestAction = async (
  input: RejectFreeRequestActionInput,
): Promise<ActionResult<RejectedFreeRequestOutput>> => {
  const result: ActionResult<RejectedFreeRequestOutput> =
    await executeSafeAction(
      {
        actionName: "rejectFreeRequest",
        roles: ["pemasok"],
        schema: rejectFreeRequestSchema,
        handler: async ({ actor, input: validInput, requestId }) =>
          await freeRequestService.rejectFreeRequest(
            actor,
            validInput.freeRequestId,
            requestId,
            validInput.rejectionReason,
          ),
      },
      input,
    );

  if (result.ok) {
    revalidateFreeRequestViews(result.data.listingId);
  }

  // Browser-owned TanStack Query state is not invalidated on the server.
  // The caller should invalidate ["listings", listingId, "my-request-status"].
  return result;
};

export const cancelFreeRequestApprovalAction = async (
  input: CancelFreeRequestApprovalActionInput,
): Promise<ActionResult<CancelledFreeRequestApprovalOutput>> => {
  const result: ActionResult<CancelledFreeRequestApprovalOutput> =
    await executeSafeAction(
      {
        actionName: "cancelFreeRequestApproval",
        roles: ["pemasok"],
        schema: cancelFreeRequestApprovalSchema,
        handler: async ({ actor, input: validInput, requestId }) =>
          await freeRequestService.cancelFreeRequestApproval(
            actor,
            validInput.freeRequestId,
            requestId,
          ),
      },
      input,
    );

  if (result.ok) {
    revalidateFreeRequestViews(result.data.listingId);
  }

  // Browser-owned TanStack Query state is not invalidated on the server.
  // The caller should invalidate ["listings", listingId, "my-request-status"].
  return result;
};


export const cancelFreeRequestAction = async (
  input: CancelFreeRequestActionInput,
): Promise<ActionResult<RequesterCancelledFreeRequestOutput>> => {
  const result: ActionResult<RequesterCancelledFreeRequestOutput> =
    await executeSafeAction(
      {
        actionName: "cancelFreeRequest",
        roles: ["peminta"],
        schema: cancelFreeRequestSchema,
        handler: async ({ actor, input: validInput, requestId }) =>
          await freeRequestService.cancelFreeRequest(
            actor,
            validInput.freeRequestId,
            requestId,
          ),
      },
      input,
    );

  if (result.ok) {
    revalidatePath("/free-requests");
  }

  // TanStack Query is browser-owned. The caller should invalidate
  // ["listings", result.data.listingId, "my-request-status"] after success.
  return result;
};

