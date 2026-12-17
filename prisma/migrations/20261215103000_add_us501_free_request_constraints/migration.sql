-- US501: enforce non-negative listing stock, pending-request uniqueness,
-- and supplier incoming-request notification aggregation.
-- Keep this migration atomic and follow the global lock order
-- (listings -> free_requests -> notifications) to prevent lock-order deadlocks.
BEGIN;

-- 1. Lock listings first to match the runtime transaction lock order
--    (listingService / freeRequestService lock listings before free_requests).
LOCK TABLE "listings" IN SHARE ROW EXCLUSIVE MODE;

-- SR-047 / SR-061: refuse to validate or silently mutate legacy negative stock.
-- Operators must reconcile actual stock before applying this migration.
DO $$
DECLARE
  negative_stock_count BIGINT;
BEGIN
  SELECT COUNT(*)
  INTO negative_stock_count
  FROM "listings"
  WHERE "stock_quantity" < 0;

  IF negative_stock_count > 0 THEN
    RAISE EXCEPTION
      'US501 migration blocked: % listing row(s) have negative stock_quantity.',
      negative_stock_count
      USING
        ERRCODE = '23514',
        HINT = 'Inspect listings WHERE stock_quantity < 0 and reconcile their actual stock before retrying this migration.';
  END IF;
END
$$;

ALTER TABLE "listings"
  ADD CONSTRAINT "listings_stock_quantity_non_negative_check"
  CHECK ("stock_quantity" >= 0)
  NOT VALID;

ALTER TABLE "listings"
  VALIDATE CONSTRAINT "listings_stock_quantity_non_negative_check";

-- 2. Lock free_requests after listings to preserve global lock ordering and
--    prevent concurrent writes between expiry cleanup and unique indexing.
LOCK TABLE "free_requests" IN SHARE ROW EXCLUSIVE MODE;

-- SR-053: expiry is based on created_at in UTC, not on scheduler execution.
-- Transition aged pending rows to expired with decided_at and append-only history.
WITH expired_pending AS (
  UPDATE "free_requests"
  SET
    "status" = 'expired',
    "decided_at" = CURRENT_TIMESTAMP,
    "updated_at" = CURRENT_TIMESTAMP
  WHERE
    "status" = 'pending'
    AND "created_at" <= CURRENT_TIMESTAMP - INTERVAL '14 days'
  RETURNING "id"
)
INSERT INTO "free_request_status_history" (
  "id",
  "free_request_id",
  "actor_type",
  "actor_user_id",
  "from_status",
  "to_status",
  "system_reason",
  "created_at"
)
SELECT
  gen_random_uuid(),
  "id",
  'system',
  NULL,
  'pending',
  'expired',
  'request_expired',
  CURRENT_TIMESTAMP
FROM expired_pending;

-- Do not invent business outcomes for multiple non-expired pending requests.
-- Stop with an actionable error instead of deleting data or falsifying history.
DO $$
DECLARE
  duplicate_pair_count BIGINT;
BEGIN
  SELECT COUNT(*)
  INTO duplicate_pair_count
  FROM (
    SELECT "requester_user_id", "listing_id"
    FROM "free_requests"
    WHERE "status" = 'pending'
    GROUP BY "requester_user_id", "listing_id"
    HAVING COUNT(*) > 1
  ) AS duplicate_pairs;

  IF duplicate_pair_count > 0 THEN
    RAISE EXCEPTION
      'US501 migration blocked: % requester/listing pair(s) still have multiple non-expired pending requests.',
      duplicate_pair_count
      USING
        ERRCODE = '23505',
        HINT = 'Review each pair and apply only a valid SR-046 state transition with a matching free_request_status_history row before retrying.';
  END IF;
END
$$;

-- SR-044: one pending request per requester and listing.
-- Expired requests must be transitioned to status=expired by the domain
-- transaction before a replacement pending request is inserted.
CREATE UNIQUE INDEX "uq_free_req_one_pending_per_requester_listing"
  ON "free_requests" ("requester_user_id", "listing_id")
  WHERE "status" = 'pending';

-- 3. US-501 / US-504: one unread incoming-request notification per supplier and listing.
CREATE UNIQUE INDEX IF NOT EXISTS "uq_notif_unread_free_req_per_listing"
  ON "notifications" ("recipient_user_id", "entity_id")
  WHERE "category" = 'free_request_incoming' AND "is_read" = FALSE;

COMMENT ON INDEX "uq_free_req_one_pending_per_requester_listing" IS
  'SR-044: one pending free request per requester and listing; expired requests must transition to expired before replacement.';
COMMENT ON INDEX "uq_notif_unread_free_req_per_listing" IS
  'US-501/US-504: aggregate unread incoming free-request notifications per supplier and listing.';
COMMENT ON CONSTRAINT "listings_stock_quantity_non_negative_check" ON "listings" IS
  'SR-047/SR-061: listing stock quantity must never be negative.';

COMMIT;
