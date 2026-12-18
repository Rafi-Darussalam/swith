-- Keep the notification inbox ordering deterministic and efficient.
CREATE INDEX "idx_notifications_recipient_updated_id"
  ON "notifications" ("recipient_user_id", "updated_at" DESC, "id" DESC);
