import { NextResponse } from "next/server";
import { z } from "zod";

import type { NotificationListResponse } from "@/modules/notification/notification-service";
import type { AppUserRole } from "@/shared/schemas/auth.schema";

const NO_STORE_CACHE_CONTROL = "no-store, private";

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
    try {
      const userId = await deps.getSessionUserId(request.headers);

      if (userId === null || userId.trim().length === 0) {
        return jsonError(
          401,
          "UNAUTHENTICATED",
          "Silakan login terlebih dahulu.",
        );
      }

      const recipient = await deps.findRecipient(userId);

      if (
        recipient === null ||
        !["pemasok", "peminta", "admin"].includes(recipient.role)
      ) {
        return jsonError(
          401,
          "UNAUTHENTICATED",
          "Sesi tidak valid. Silakan login kembali.",
        );
      }

      const rawQuery: Record<string, string> = {};
      for (const [key, value] of new URL(request.url).searchParams.entries()) {
        if (Object.prototype.hasOwnProperty.call(rawQuery, key)) {
          return jsonError(
            400,
            "VALIDATION_ERROR",
            "Parameter halaman atau batas data tidak valid.",
          );
        }

        rawQuery[key] = value;
      }

      const parsedQuery = notificationQuerySchema.safeParse(rawQuery);

      if (!parsedQuery.success) {
        return jsonError(
          400,
          "VALIDATION_ERROR",
          "Parameter halaman atau batas data tidak valid.",
        );
      }

      const result = await deps.listNotifications({
        recipientUserId: userId,
        page: parsedQuery.data.page,
        limit: parsedQuery.data.limit,
      });

      return NextResponse.json(result, {
        status: 200,
        headers: { "Cache-Control": NO_STORE_CACHE_CONTROL },
      });
    } catch {
      return jsonError(
        500,
        "INTERNAL_ERROR",
        "Notifikasi belum dapat diambil. Silakan coba lagi.",
      );
    }
  };

  return { GET };
};
