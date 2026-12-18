import { z } from "zod";

import { fetchJson } from "@/lib/api-client";

const notificationListItemSchema = z.strictObject({
  id: z.uuid(),
  type: z.string().min(1),
  title: z.string().min(1),
  message: z.string(),
  aggregatedCount: z.number().int().min(1),
  targetPath: z.enum([
    "/supplier/listings",
    "/free-requests",
    "/admin/disputes",
    "/supplier/orders",
    "/orders",
    "/",
  ]),
  isRead: z.boolean(),
  createdAt: z.iso.datetime(),
});

export const notificationListResponseSchema = z.strictObject({
  data: z.array(notificationListItemSchema),
  meta: z.strictObject({
    page: z.number().int().min(1),
    limit: z.number().int().min(1).max(30),
    total: z.number().int().min(0),
    totalPages: z.number().int().min(0),
    unreadCount: z.number().int().min(0),
  }),
});

export type NotificationListResponse = z.infer<
  typeof notificationListResponseSchema
>;
export type NotificationListItem = NotificationListResponse["data"][number];

export const fetchNotificationPage = async (
  page: number,
  signal?: AbortSignal,
): Promise<NotificationListResponse> =>
  await fetchJson(
    `/api/v1/notifications?page=${page}&limit=30`,
    notificationListResponseSchema,
    {
      signal,
      cache: "no-store",
      fallbackErrorMessage: "Gagal memuat notifikasi.",
      invalidFormatMessage: "Format data notifikasi dari server tidak sesuai.",
    },
  );
