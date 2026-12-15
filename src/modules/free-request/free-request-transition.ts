import type { Prisma } from "@/generated/prisma/client";

export type FreeRequestStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "cancelled"
  | "expired"
  | "cancelled_by_supplier";

const ALLOWED_TRANSITIONS: Record<
  FreeRequestStatus,
  readonly FreeRequestStatus[]
> = {
  pending: ["approved", "rejected", "cancelled", "expired"],
  approved: ["cancelled_by_supplier"],
  rejected: [],
  cancelled: [],
  expired: [],
  cancelled_by_supplier: [],
};

export const assertValidFreeRequestTransition = (
  fromStatus: FreeRequestStatus,
  toStatus: FreeRequestStatus,
) => {
  if (!ALLOWED_TRANSITIONS[fromStatus].includes(toStatus)) {
    throw new Error(
      "Invalid Free Request transition: " + fromStatus + " -> " + toStatus,
    );
  }
};

export interface TransitionFreeRequestsInput {
  where: Prisma.FreeRequestWhereInput;
  fromStatus: FreeRequestStatus;
  toStatus: FreeRequestStatus;
  data?: Omit<Prisma.FreeRequestUpdateManyMutationInput, "status">;
}

/**
 * The only production gateway for changing an existing Free Request status.
 * The returned rows are exactly the records whose transition succeeded;
 * callers must derive status history and side effects from this result.
 */
export const transitionFreeRequests = async (
  tx: Prisma.TransactionClient,
  input: TransitionFreeRequestsInput,
) => {
  assertValidFreeRequestTransition(input.fromStatus, input.toStatus);

  return await tx.freeRequest.updateManyAndReturn({
    where: {
      ...input.where,
      status: input.fromStatus,
    },
    data: {
      ...input.data,
      status: input.toStatus,
    },
    select: {
      id: true,
      requesterUserId: true,
    },
  });
};
