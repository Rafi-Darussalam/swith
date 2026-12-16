-- SR-043: At most 1 pending_payment order per requester per listing
CREATE UNIQUE INDEX "uq_order_one_pending_per_requester_listing"
  ON "orders" ("requester_user_id", "listing_id")
  WHERE "status" = 'pending_payment';

-- SR-047, SR-061, SR-401-04: Listing stock must never be negative
ALTER TABLE "listings"
  ADD CONSTRAINT "chk_listings_stock_non_negative"
  CHECK ("stock_quantity" >= 0);

-- US-401, SR-401-02: Order quantity, unit price snapshot, and total amount integrity
ALTER TABLE "orders"
  ADD CONSTRAINT "chk_orders_quantity_positive"
  CHECK ("quantity" >= 1);

ALTER TABLE "orders"
  ADD CONSTRAINT "chk_orders_unit_price_positive"
  CHECK ("unit_price_snapshot" > 0);

ALTER TABLE "orders"
  ADD CONSTRAINT "chk_orders_total_amount_consistent"
  CHECK ("total_amount" = "unit_price_snapshot" * "quantity");
