import { randomUUID } from "node:crypto";

import { NextResponse } from "next/server";
import { z } from "zod";

import { logSecurityEvent } from "@/lib/logger";
import type { NotificationListResponse } from "@/modules/notification";
import type { AppUserRole } from "@/shared/schemas/auth.schema";

const NO_STORE_CACHE_CONTROL = "no-store, private";
const HTTP_BAD_REQUEST = 400;
const HTTP_UNAUTHORIZED = 401;
const HTTP_INTERNAL_SERVER_ERROR = 500;

const notificationQuerySchema = z.strictObject({
  page: z
    .string()
    .regex(/^[1-9]\d{0,13}$/u)
    .default("1")
    .transform(Number),
  limit: z
    .string()
    .regex(/^(?:[1-9]|[12]\d|30)$/u)
    .default("20")
    .transform(Number),
});

export interface NotificationRecipientRecord {
  role: AppUserRole;
}

export interface NotificationRouteDependencies {
  getSessionUserId: (
    headers: Headers,
  ) => Promise<string | null> | string | null;
  findRecipient: (
    userId: string,
  ) =>
    | Promise<NotificationRecipientRecord | null>
    | NotificationRecipientRecord
    | null;
  listNotifications: (params: {
    recipientUserId: string;
    recipientRole: AppUserRole;
    page: number;
    limit: number;
  }) => Promise<NotificationListResponse>;
}

const jsonError = (status: number, code: string, message: string) =>
  NextResponse.json(
    { error: { code, message } },
    {
      status,
      headers: { "Cache-Control": NO_STORE_CACHE_CONTROL },
    },
  );

export const createNotificationRouteHandler = (
  deps: NotificationRouteDependencies,
) => {
  const GET = async (request: Request) => {
    const requestId = randomUUID();
    let actorId = "anonymous";

    try {
      const userId = await deps.getSessionUserId(request.headers);

      if (userId === null || userId.trim().length === 0) {
        return jsonError(
          HTTP_UNAUTHORIZED,
          "UNAUTHENTICATED",
          "Silakan login terlebih dahulu.",
        );
      }

      actorId = userId;
      const recipient = await deps.findRecipient(userId);

      if (
        recipient === null ||
        !["pemasok", "peminta", "admin"].includes(recipient.role)
      ) {
        return jsonError(
          HTTP_UNAUTHORIZED,
          "UNAUTHENTICATED",
          "Sesi tidak valid. Silakan login kembali.",
        );
      }

      const searchParams = new URL(request.url).searchParams;
      const queryKeys = [...searchParams.keys()];

      if (new Set(queryKeys).size !== queryKeys.length) {
        return jsonError(
          HTTP_BAD_REQUEST,
          "VALIDATION_ERROR",
          "Parameter halaman atau batas data tidak valid.",
        );
      }

      const parsedQuery = notificationQuerySchema.safeParse(
        Object.fromEntries(searchParams.entries()),
      );

      if (!parsedQuery.success) {
        return jsonError(
          HTTP_BAD_REQUEST,
          "VALIDATION_ERROR",
          "Parameter halaman atau batas data tidak valid.",
        );
      }

      const result = await deps.listNotifications({
        recipientUserId: userId,
        recipientRole: recipient.role,
        page: parsedQuery.data.page,
        limit: parsedQuery.data.limit,
      });

      return NextResponse.json(result, {
        status: 200,
        headers: { "Cache-Control": NO_STORE_CACHE_CONTROL },
      });
    } catch (error) {
      logSecurityEvent({
        component: "api",
        actorId,
        event: "notifications.list.internal_error",
        outcome: "error",
        requestId,
        details: {
          errorName: error instanceof Error ? error.name : "UnknownError",
        },
      });

      return jsonError(
        HTTP_INTERNAL_SERVER_ERROR,
        "INTERNAL_ERROR",
        "Notifikasi belum dapat diambil. Silakan coba lagi.",
      );
    }
  };

  return { GET };
};
