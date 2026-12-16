import { randomUUID } from "node:crypto";

import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

import { logSecurityEvent } from "@/lib/logger";
import {
  runCronTick,
  verifyInternalCronSecret,
} from "@/modules/order/cron-service";

export const POST = async (request: NextRequest) => {
  const requestId = randomUUID();
  const cronSecret = request.headers.get("x-cron-secret");

  if (!verifyInternalCronSecret(cronSecret)) {
    logSecurityEvent({
      component: "cron",
      actorId: "anonymous",
      event: "cron_tick.unauthorized",
      outcome: "denied",
      requestId,
    });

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
    const result = await runCronTick({ requestId });

    return NextResponse.json({ data: result }, { status: 200 });
  } catch (error) {
    logSecurityEvent({
      component: "cron",
      actorId: "system",
      event: "cron_tick.internal_error",
      outcome: "error",
      requestId,
      details: {
        errorName: error instanceof Error ? error.name : "UnknownError",
      },
    });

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
