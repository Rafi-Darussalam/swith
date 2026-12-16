"use server";

import { revalidatePath } from "next/cache";

import {
  confirmOrderReceipt,
  confirmOrderReceiptInputSchema,
} from "@/features/order/confirm-receipt";
import {
  createOrder,
  createOrderInputSchema,
} from "@/features/order/create-order";
import {
  initiateOrderPayment,
  initiatePaymentInputSchema,
} from "@/features/order/initiate-payment";
import {
  createOrderDispute,
  createOrderDisputeInputSchema,
  decideOrderDispute,
  decideOrderDisputeInputSchema,
} from "@/features/order/order-dispute";
import { executeSafeAction } from "@/lib/safe-action";

export const createOrderAction = async (rawInput: unknown) =>
  await executeSafeAction(
    {
      actionName: "createOrderAction",
      roles: ["peminta"],
      schema: createOrderInputSchema,
      handler: async ({
        actor,
        input,
      }: {
        actor: { userId: string; role: string };
        input: ReturnType<typeof createOrderInputSchema.parse>;
      }) => {
        const data = await createOrder({
          requesterUserId: actor.userId,
          role: actor.role,
          input,
        });

        revalidatePath("/orders");
        revalidatePath(`/listings/${input.listingId}`);

        return data;
      },
    },
    rawInput as never,
  );

export const initiateOrderPaymentAction = async (rawInput: unknown) =>
  await executeSafeAction(
    {
      actionName: "initiateOrderPaymentAction",
      roles: ["peminta"],
      schema: initiatePaymentInputSchema,
      handler: async ({
        actor,
        input,
      }: {
        actor: { userId: string; role: string };
        input: ReturnType<typeof initiatePaymentInputSchema.parse>;
      }) => {
        const data = await initiateOrderPayment({
          requesterUserId: actor.userId,
          orderId: input.orderId,
        });

        revalidatePath(`/orders/${input.orderId}`);

        return data;
      },
    },
    rawInput as never,
  );

export const confirmOrderReceiptAction = async (rawInput: unknown) =>
  await executeSafeAction(
    {
      actionName: "confirmOrderReceiptAction",
      roles: ["peminta"],
      schema: confirmOrderReceiptInputSchema,
      handler: async ({
        actor,
        input,
      }: {
        actor: { userId: string; role: string };
        input: ReturnType<typeof confirmOrderReceiptInputSchema.parse>;
      }) => {
        const data = await confirmOrderReceipt({
          requesterUserId: actor.userId,
          orderId: input.orderId,
        });

        revalidatePath(`/orders/${input.orderId}`);
        revalidatePath("/supplier/orders");

        return data;
      },
    },
    rawInput as never,
  );

export const createOrderDisputeAction = async (rawInput: unknown) =>
  await executeSafeAction(
    {
      actionName: "createOrderDisputeAction",
      roles: ["peminta"],
      schema: createOrderDisputeInputSchema,
      handler: async ({
        actor,
        input,
      }: {
        actor: { userId: string; role: string };
        input: ReturnType<typeof createOrderDisputeInputSchema.parse>;
      }) => {
        const data = await createOrderDispute({
          requesterUserId: actor.userId,
          orderId: input.orderId,
          reason: input.reason,
        });

        revalidatePath(`/orders/${input.orderId}`);
        revalidatePath("/admin/disputes");

        return data;
      },
    },
    rawInput as never,
  );

export const decideOrderDisputeAction = async (rawInput: unknown) =>
  await executeSafeAction(
    {
      actionName: "decideOrderDisputeAction",
      roles: ["admin"],
      schema: decideOrderDisputeInputSchema,
      handler: async ({
        actor,
        input,
      }: {
        actor: { userId: string; role: string };
        input: ReturnType<typeof decideOrderDisputeInputSchema.parse>;
      }) => {
        const data = await decideOrderDispute({
          adminUserId: actor.userId,
          role: actor.role,
          orderId: input.orderId,
          decision: input.decision,
          decisionNote: input.decisionNote,
        });

        revalidatePath("/admin/disputes");
        revalidatePath(`/orders/${input.orderId}`);

        return data;
      },
    },
    rawInput as never,
  );
