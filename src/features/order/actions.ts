"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";

import {
  type ConfirmOrderReceiptOutput,
  confirmOrderReceipt,
  confirmOrderReceiptInputSchema,
} from "@/features/order/confirm-receipt";
import {
  type CreateOrderOutput,
  createOrder,
  createOrderInputSchema,
  OrderDomainError,
} from "@/features/order/create-order";
import {
  type InitiatePaymentOutput,
  initiateOrderPayment,
  initiatePaymentInputSchema,
} from "@/features/order/initiate-payment";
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

export const createOrderAction = async (
  rawInput: unknown,
): Promise<ActionResult<CreateOrderOutput>> => {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (session === null) {
    return {
      ok: false,
      error: {
        code: "UNAUTHENTICATED",
        message: "Silakan login terlebih dahulu untuk membuat pesanan.",
      },
    };
  }

  const parsed = createOrderInputSchema.safeParse(rawInput);

  if (!parsed.success) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Data pesanan tidak valid.",
      },
    };
  }

  try {
    const userRole =
      "role" in session.user && typeof session.user.role === "string"
        ? session.user.role
        : undefined;

    const data = await createOrder({
      requesterUserId: session.user.id,
      role: userRole,
      input: parsed.data,
    });

    revalidatePath("/orders");
    revalidatePath(`/listings/${parsed.data.listingId}`);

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
