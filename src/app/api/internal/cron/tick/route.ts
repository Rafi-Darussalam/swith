import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

import {
  retryPendingSettlements,
  verifyInternalCronSecret,
} from "@/features/order/settlement-retry";

export const POST = async (request: NextRequest) => {
  const cronSecret = request.headers.get("x-cron-secret");

  if (!verifyInternalCronSecret(cronSecret)) {
    return NextResponse.json(
      {
        error: {
          code: "UNAUTHENTICATED",
          message: "Unauthorized internal cron invocation.",
        },
      },
      { status: 401 },
    );
  }

  try {
    const result = await retryPendingSettlements();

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
