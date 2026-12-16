"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";

import {
  type ConfirmOrderReceiptOutput,
  confirmOrderReceipt,
  confirmOrderReceiptInputSchema,
} from "@/features/order/confirm-receipt";
import {
  type InitiatePaymentOutput,
  initiateOrderPayment,
  initiatePaymentInputSchema,
} from "@/features/order/initiate-payment";
import { OrderDomainError } from "@/features/order/order-error";
import { auth } from "@/lib/auth";

export type ActionResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      error: {
        code: string;
        message: string;
        fieldErrors?: Record<string, string[]>;
        details?: Record<string, unknown>;
      };
    };

export const initiateOrderPaymentAction = async (
  rawInput: unknown,
): Promise<ActionResult<InitiatePaymentOutput>> => {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (session === null) {
    return {
      ok: false,
      error: {
        code: "UNAUTHENTICATED",
        message: "Silakan login terlebih dahulu.",
      },
    };
  }

  const parsed = initiatePaymentInputSchema.safeParse(rawInput);

  if (!parsed.success) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "ID pesanan tidak valid.",
      },
    };
  }

  try {
    const data = await initiateOrderPayment({
      requesterUserId: session.user.id,
      orderId: parsed.data.orderId,
    });

    revalidatePath(`/orders/${parsed.data.orderId}`);

    return { ok: true, data };
  } catch (error) {
    if (error instanceof OrderDomainError) {
      return {
        ok: false,
        error: {
          code: error.code,
          message: error.message,
          details: error.details,
        },
      };
    }

    return {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "Terjadi kesalahan pada server.",
      },
    };
  }
};

export const confirmOrderReceiptAction = async (
  rawInput: unknown,
): Promise<ActionResult<ConfirmOrderReceiptOutput>> => {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (session === null) {
    return {
      ok: false,
      error: {
        code: "UNAUTHENTICATED",
        message: "Silakan login terlebih dahulu.",
      },
    };
  }

  const parsed = confirmOrderReceiptInputSchema.safeParse(rawInput);

  if (!parsed.success) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "ID pesanan tidak valid.",
      },
    };
  }

  try {
    const data = await confirmOrderReceipt({
      requesterUserId: session.user.id,
      orderId: parsed.data.orderId,
    });

    revalidatePath(`/orders/${parsed.data.orderId}`);
    revalidatePath("/supplier/orders");

    return { ok: true, data };
  } catch (error) {
    if (error instanceof OrderDomainError) {
      return {
        ok: false,
        error: {
          code: error.code,
          message: error.message,
          details: error.details,
        },
      };
    }

    return {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "Terjadi kesalahan pada server.",
      },
    };
  }
};
