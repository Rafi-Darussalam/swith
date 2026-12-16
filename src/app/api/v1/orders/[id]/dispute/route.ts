import { headers } from "next/headers";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { z } from "zod";

import { getOrderDispute } from "@/features/order/order-dispute";
import { OrderDomainError } from "@/features/order/create-order";
import { auth } from "@/lib/auth";

const orderIdSchema = z.uuid();

export const GET = async (
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) => {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (session === null) {
    return NextResponse.json(
      {
        error: {
          code: "UNAUTHENTICATED",
          message: "Silakan login terlebih dahulu.",
        },
      },
      { status: 401 },
    );
  }

  const { id } = await context.params;
  const parsedId = orderIdSchema.safeParse(id);

  if (!parsedId.success) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Format ID pesanan tidak valid.",
        },
      },
      { status: 400 },
    );
  }

  try {
    const userRole =
      "role" in session.user && typeof session.user.role === "string"
        ? session.user.role
        : undefined;

    const data = await getOrderDispute({
      userId: session.user.id,
      role: userRole,
      orderId: parsedId.data,
    });

    return NextResponse.json(
      { data },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store, private",
        },
      },
    );
  } catch (error) {
    if (error instanceof OrderDomainError) {
      return NextResponse.json(
        {
          error: {
            code: error.code,
            message: error.message,
          },
        },
        { status: error.httpStatus },
      );
    }

    return NextResponse.json(
      {
        error: {
          code: "INTERNAL_ERROR",
          message: "Terjadi kesalahan pada server.",
        },
      },
      { status: 500 },
    );
  }
};
