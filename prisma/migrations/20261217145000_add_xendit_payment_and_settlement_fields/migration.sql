-- AlterEnum
ALTER TYPE "SettlementStatus" ADD VALUE IF NOT EXISTS 'pending_compliance';
ALTER TYPE "SettlementStatus" ADD VALUE IF NOT EXISTS 'rejected';
ALTER TYPE "SettlementStatus" ADD VALUE IF NOT EXISTS 'reversed';
ALTER TYPE "SettlementStatus" ADD VALUE IF NOT EXISTS 'manual_review';

-- AlterTable
ALTER TABLE "payment_transactions"
  ADD COLUMN "reference_id" VARCHAR(128),
  ADD COLUMN "payment_session_id" VARCHAR(128),
  ADD COLUMN "payment_request_id" VARCHAR(128),
  ADD COLUMN "payment_id" VARCHAR(128),
  ADD COLUMN "currency" VARCHAR(10) NOT NULL DEFAULT 'IDR',
  ADD COLUMN "payment_link_url" TEXT,
  ADD COLUMN "failure_reason" VARCHAR(255);

-- AlterTable
ALTER TABLE "escrow_settlements"
  ADD COLUMN "currency" VARCHAR(10) NOT NULL DEFAULT 'IDR',
  ADD COLUMN "reference_id" VARCHAR(128);

-- CreateIndex
CREATE UNIQUE INDEX "payment_transactions_reference_id_key" ON "payment_transactions"("reference_id");

-- CreateIndex
CREATE UNIQUE INDEX "payment_transactions_payment_session_id_key" ON "payment_transactions"("payment_session_id");

-- CreateIndex
CREATE UNIQUE INDEX "payment_transactions_payment_request_id_key" ON "payment_transactions"("payment_request_id");

-- CreateIndex
CREATE UNIQUE INDEX "payment_transactions_payment_id_key" ON "payment_transactions"("payment_id");

-- CreateIndex
CREATE INDEX "payment_transactions_status_created_at_idx" ON "payment_transactions"("status", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "escrow_settlements_reference_id_key" ON "escrow_settlements"("reference_id");
