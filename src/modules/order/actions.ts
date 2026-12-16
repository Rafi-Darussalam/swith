"use server";

import { revalidatePath } from "next/cache";

import type { ActionResult } from "@/lib/errors";
import { executeSafeAction } from "@/lib/safe-action";

import { createOrderDispute, decideOrderDispute } from "./dispute-service";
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
    revalidatePath("/admin/disputes");
  }

  return result;
};

export const decideOrderDisputeAction = async (
  input: DecideOrderDisputeInput,
): Promise<ActionResult<DecideOrderDisputeOutput>> => {
  const result = await executeSafeAction(
    {
      actionName: "decideOrderDispute",
      roles: ["admin"],
      schema: decideOrderDisputeInputSchema,
      handler: async ({ actor, input: validInput, requestId }) =>
        await decideOrderDispute(actor, validInput, { requestId }),
    },
    input,
  );

  if (result.ok) {
    revalidatePath("/admin/disputes");
    revalidatePath("/orders");
    revalidatePath(`/orders/${input.orderId}`);
    revalidatePath("/supplier/orders");
  }

  return result;
};
