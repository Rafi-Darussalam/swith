"use server";

import { revalidatePath } from "next/cache";

import type { ActionResult } from "@/lib/errors";
import { executeSafeAction } from "@/lib/safe-action";
import {
  decideOrderDisputeSchema,
  retryDisputeSettlementSchema,
} from "@/shared/schemas/dispute";
import type {
  DecideOrderDisputeInput as AdminDecideOrderDisputeInput,
  RetryDisputeSettlementInput,
} from "@/shared/schemas/dispute";

import {
  createOrderDispute,
  decideOrderDispute,
  disputeService,
} from "./dispute-service";
import {
  cancelOrder,
  confirmOrderReceipt,
  initiateOrderPayment,
} from "./order-lifecycle-service";
import {
  cancelOrderInputSchema,
  confirmOrderReceiptInputSchema,
  createOrderDisputeInputSchema,
  createOrderInputSchema,
  decideOrderDisputeInputSchema,
  initiateOrderPaymentInputSchema,
} from "./order-schema";
import type {
  CancelOrderInput,
  CancelOrderOutput,
  ConfirmOrderReceiptInput,
  ConfirmOrderReceiptOutput,
  CreateOrderDisputeInput,
  CreateOrderDisputeOutput,
  CreateOrderInput,
  CreateOrderOutput,
  DecideOrderDisputeInput,
  DecideOrderDisputeOutput,
  InitiateOrderPaymentInput,
  InitiateOrderPaymentOutput,
} from "./order-schema";
import { orderService } from "./order-service";

const ADMIN_DECISION_RATE_LIMIT = {
  limit: 30,
  windowSeconds: 600,
} as const;

const ADMIN_RETRY_RATE_LIMIT = {
  limit: 20,
  windowSeconds: 600,
} as const;

export const createOrderAction = async (
  input: CreateOrderInput,
): Promise<ActionResult<CreateOrderOutput>> => {
  const result = await executeSafeAction(
    {
      actionName: "createOrder",
      roles: ["peminta"],
      schema: createOrderInputSchema,
      handler: async ({ actor, input: validInput, requestId }) =>
        await orderService.createOrder(actor, validInput, { requestId }),
    },
    input,
  );

  if (result.ok) {
    revalidatePath("/orders");
    revalidatePath("/supplier/orders");
    revalidatePath(`/listings/${input.listingId}`);
  }

  return result;
};

export const initiateOrderPaymentAction = async (
  input: InitiateOrderPaymentInput,
): Promise<ActionResult<InitiateOrderPaymentOutput>> => {
  const result = await executeSafeAction(
    {
      actionName: "initiateOrderPayment",
      roles: ["peminta"],
      schema: initiateOrderPaymentInputSchema,
      handler: async ({ actor, input: validInput, requestId }) =>
        await initiateOrderPayment(actor, validInput, { requestId }),
    },
    input,
  );

  if (result.ok) {
    revalidatePath(`/orders/${input.orderId}`);
  }

  return result;
};

export const cancelOrderAction = async (
  input: CancelOrderInput,
): Promise<ActionResult<CancelOrderOutput>> => {
  const result = await executeSafeAction(
    {
      actionName: "cancelOrder",
      roles: ["peminta"],
      schema: cancelOrderInputSchema,
      handler: async ({ actor, input: validInput, requestId }) =>
        await cancelOrder(actor, validInput, { requestId }),
    },
    input,
  );

  if (result.ok) {
    revalidatePath("/orders");
    revalidatePath(`/orders/${input.orderId}`);
    revalidatePath("/supplier/orders");
  }

  return result;
};

export const confirmOrderReceiptAction = async (
  input: ConfirmOrderReceiptInput,
): Promise<ActionResult<ConfirmOrderReceiptOutput>> => {
  const result = await executeSafeAction(
    {
      actionName: "confirmOrderReceipt",
      roles: ["peminta"],
      schema: confirmOrderReceiptInputSchema,
      handler: async ({ actor, input: validInput, requestId }) =>
        await confirmOrderReceipt(actor, validInput, { requestId }),
    },
    input,
  );

  if (result.ok) {
    revalidatePath("/orders");
    revalidatePath(`/orders/${input.orderId}`);
    revalidatePath("/supplier/orders");
  }

  return result;
};

export const createOrderDisputeAction = async (
  input: CreateOrderDisputeInput,
): Promise<ActionResult<CreateOrderDisputeOutput>> => {
  const result = await executeSafeAction(
    {
      actionName: "createOrderDispute",
      roles: ["peminta"],
      schema: createOrderDisputeInputSchema,
      handler: async ({ actor, input: validInput, requestId }) =>
        await createOrderDispute(actor, validInput, { requestId }),
    },
    input,
  );

  if (result.ok) {
    revalidatePath("/orders");
    revalidatePath(`/orders/${input.orderId}`);
    revalidatePath("/supplier/orders");
    revalidatePath("/admin");
    revalidatePath("/admin/disputes");
  }

  return result;
};

export const decideOrderDisputeAction = async (
  input: AdminDecideOrderDisputeInput,
) => {
  const result = await executeSafeAction(
    {
      actionName: "decideOrderDispute",
      roles: ["admin"],
      rateLimit: ADMIN_DECISION_RATE_LIMIT,
      schema: decideOrderDisputeSchema,
      handler: async ({ actor, input: validInput, requestId }) =>
        await disputeService.decideOrderDispute(actor, validInput, requestId),
    },
    input,
  );

  if (result.ok) {
    revalidatePath("/admin");
    revalidatePath("/admin/disputes");
    revalidatePath(`/admin/disputes/${result.data.disputeId}`);
    revalidatePath("/orders");
    revalidatePath("/supplier/orders");
  }

  return result;
};

export const decideOrderDisputeByOrderAction = async (
  input: DecideOrderDisputeInput,
): Promise<ActionResult<DecideOrderDisputeOutput>> => {
  const result = await executeSafeAction(
    {
      actionName: "decideOrderDispute",
      roles: ["admin"],
      rateLimit: ADMIN_DECISION_RATE_LIMIT,
      schema: decideOrderDisputeInputSchema,
      handler: async ({ actor, input: validInput, requestId }) =>
        await decideOrderDispute(actor, validInput, { requestId }),
    },
    input,
  );

  if (result.ok) {
    revalidatePath("/admin");
    revalidatePath("/admin/disputes");
    revalidatePath("/orders");
    revalidatePath(`/orders/${input.orderId}`);
    revalidatePath("/supplier/orders");
  }

  return result;
};

export const retryDisputeSettlementAction = async (
  input: RetryDisputeSettlementInput,
) => {
  const result = await executeSafeAction(
    {
      actionName: "retryDisputeSettlement",
      roles: ["admin"],
      rateLimit: ADMIN_RETRY_RATE_LIMIT,
      schema: retryDisputeSettlementSchema,
      handler: async ({ actor, input: validInput, requestId }) =>
        await disputeService.retryDisputeSettlement(
          actor,
          validInput,
          requestId,
        ),
    },
    input,
  );

  if (result.ok) {
    revalidatePath("/admin");
    revalidatePath("/admin/disputes");
    revalidatePath(`/admin/disputes/${result.data.disputeId}`);
    revalidatePath("/orders");
    revalidatePath("/supplier/orders");
  }

  return result;
};
