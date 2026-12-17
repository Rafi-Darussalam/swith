-- US504: one unread incoming-request notification per supplier and listing.
CREATE UNIQUE INDEX "uq_notif_unread_free_req_per_listing"
  ON "notifications" ("recipient_user_id", "entity_id")
  WHERE "category" = 'free_request_incoming' AND "is_read" = FALSE;

-- Keep the notification inbox ordering deterministic and efficient.
CREATE INDEX "idx_notifications_recipient_updated_id"
  ON "notifications" ("recipient_user_id", "updated_at" DESC, "id" DESC);
