import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

import {
  runAutoConfirmOrders,
  verifyCronSecret,
} from "@/features/order/auto-confirm-orders";

export const POST = async (request: NextRequest) => {
  const authHeader = request.headers.get("authorization");

  if (!verifyCronSecret(authHeader)) {
    return NextResponse.json(
      {
        error: {
          code: "UNAUTHENTICATED",
          message: "Unauthorized cron invocation.",
        },
      },
      { status: 401 },
    );
  }

  try {
    const result = await runAutoConfirmOrders();

    return NextResponse.json({ data: result }, { status: 200 });
  } catch {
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
