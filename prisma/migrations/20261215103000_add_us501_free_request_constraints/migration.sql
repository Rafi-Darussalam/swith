-- US501: enforce pending-request uniqueness and non-negative listing stock.
-- Keep this migration atomic: legacy expiry reconciliation must roll back if
-- the pending-request invariant cannot be established.
BEGIN;

-- Prevent concurrent writes from introducing a duplicate pending pair between
-- the data check and creation of the unique partial index.
LOCK TABLE "free_requests" IN SHARE ROW EXCLUSIVE MODE;

-- SR-053: expiry is based on created_at in UTC, not on scheduler execution.
-- Existing pending rows that have already aged beyond 14 days are transitioned
-- to expired before indexing; retain an append-only system history record.
WITH expired_pending AS (
  UPDATE "free_requests"
  SET
    "status" = 'expired',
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
  'us501_migration_expired_pending_cleanup',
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

-- SR-047 / SR-061: enforce non-negative stock for all new and updated rows.
-- NOT VALID avoids failing deployment on any legacy invalid row; PostgreSQL
-- still enforces this CHECK for subsequent INSERTs and UPDATEs.
LOCK TABLE "listings" IN SHARE ROW EXCLUSIVE MODE;

ALTER TABLE "listings"
  ADD CONSTRAINT "listings_stock_quantity_non_negative_check"
  CHECK ("stock_quantity" >= 0)
  NOT VALID;

-- Fully validate the constraint when existing data already satisfies it.
-- If not, leave it NOT VALID (but enforced for writes) and report remediation.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM "listings"
    WHERE "stock_quantity" < 0
  ) THEN
    RAISE WARNING
      'listings_stock_quantity_non_negative_check was added NOT VALID because legacy negative stock rows exist; remediate those rows and VALIDATE the constraint in a follow-up migration.';
  ELSE
    ALTER TABLE "listings"
      VALIDATE CONSTRAINT "listings_stock_quantity_non_negative_check";
  END IF;
END
$$;

COMMENT ON INDEX "uq_free_req_one_pending_per_requester_listing" IS
  'SR-044: one pending free request per requester and listing; expired requests must transition to expired before replacement.';
COMMENT ON CONSTRAINT "listings_stock_quantity_non_negative_check" ON "listings" IS
  'SR-047/SR-061: listing stock quantity must never be negative.';

COMMIT;
