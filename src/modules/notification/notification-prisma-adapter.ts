import { randomUUID } from "node:crypto";

import type { Prisma } from "@/generated/prisma/client";

import { buildFreeRequestIncomingNotification } from "./notification-service";

/**
 * Upserts the supplier's unread incoming-request notification for a listing
 * inside the caller's PostgreSQL transaction, aggregating concurrent requests
 * atomically via `uq_notif_unread_free_req_per_listing`.
 */
export const createFreeRequestIncomingNotification = async (
  tx: Prisma.TransactionClient,
  params: {
    recipientUserId: string;
    listingId: string;
    listingTitleSnapshot: string;
    createdAt: Date;
  },
) => {
  const content = buildFreeRequestIncomingNotification(
    params.listingTitleSnapshot,
  );

  await tx.$executeRaw`
    INSERT INTO "notifications" (
      "id",
      "recipient_user_id",
      "category",
      "entity_type",
      "entity_id",
      "dedup_key",
      "title",
      "body",
      "aggregated_count",
      "is_read",
      "created_at",
      "updated_at"
    )
    VALUES (
      ${randomUUID()}::uuid,
      ${params.recipientUserId},
      'free_request_incoming',
      'listing',
      ${params.listingId}::uuid,
      NULL,
      ${content.title},
      ${content.body},
      1,
      FALSE,
      ${params.createdAt},
      ${params.createdAt}
    )
    ON CONFLICT ("recipient_user_id", "entity_id")
      WHERE "category" = 'free_request_incoming' AND "is_read" = FALSE
    DO UPDATE SET
      "aggregated_count" = "notifications"."aggregated_count" + 1,
      "updated_at" = GREATEST(
        "notifications"."updated_at",
        EXCLUDED."updated_at"
      )
  `;
};
