import { randomUUID } from "node:crypto";

import { headers } from "next/headers";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { z } from "zod";

import { auth } from "@/lib/auth";
import { DomainError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { getOrderDetail } from "@/modules/order/order-lifecycle-service";

const orderIdSchema = z.uuid();

const PRIVATE_NO_STORE_HEADERS = {
  "Cache-Control": "no-store, private",
} as const;

export const GET = async (
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) => {
  const requestId = randomUUID();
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
      { status: 401, headers: PRIVATE_NO_STORE_HEADERS },
    );
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true },
  });

  if (user === null) {
    return NextResponse.json(
      {
        error: {
          code: "UNAUTHENTICATED",
          message: "Sesi tidak valid. Silakan login kembali.",
        },
      },
      { status: 401, headers: PRIVATE_NO_STORE_HEADERS },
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
      { status: 400, headers: PRIVATE_NO_STORE_HEADERS },
    );
  }

  try {
    const data = await getOrderDetail(
      { userId: session.user.id, role: user.role },
      parsedId.data,
      { requestId },
    );

    return NextResponse.json(
      { data },
      { status: 200, headers: PRIVATE_NO_STORE_HEADERS },
    );
  } catch (error) {
    if (error instanceof DomainError) {
      return NextResponse.json(
        {
          error: {
            code: error.code,
            message: error.safeMessage,
            ...(error.details !== undefined ? { details: error.details } : {}),
          },
        },
        { status: error.httpStatus, headers: PRIVATE_NO_STORE_HEADERS },
      );
    }

    return NextResponse.json(
      {
        error: {
          code: "INTERNAL_ERROR",
          message: "Terjadi kesalahan pada server.",
        },
      },
      { status: 500, headers: PRIVATE_NO_STORE_HEADERS },
    );
  }
};
