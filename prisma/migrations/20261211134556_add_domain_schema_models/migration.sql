-- CreateEnum
CREATE TYPE "FreeRequestStatus" AS ENUM ('pending', 'approved', 'rejected', 'cancelled', 'expired', 'cancelled_by_supplier');

-- CreateEnum
CREATE TYPE "ActorType" AS ENUM ('requester', 'supplier', 'system');

-- CreateEnum
CREATE TYPE "NotificationEntityType" AS ENUM ('order', 'free_request', 'listing');

-- CreateEnum
CREATE TYPE "ListingCategory" AS ENUM ('bahan_sisa_produksi', 'barang_berlebih', 'barang_bekas_layak_pakai');

-- CreateEnum
CREATE TYPE "ListingType" AS ENUM ('paid', 'free');

-- CreateEnum
CREATE TYPE "ListingStatus" AS ENUM ('active', 'out_of_stock', 'closed');

-- CreateEnum
CREATE TYPE "OrderStatus" AS ENUM ('pending_payment', 'paid', 'completed', 'cancelled', 'disputed', 'refunded');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('initiated', 'paid', 'failed', 'expired', 'late_paid');

-- CreateEnum
CREATE TYPE "SettlementType" AS ENUM ('payout', 'refund');

-- CreateEnum
CREATE TYPE "SettlementTrigger" AS ENUM ('manual_confirm', 'auto_confirm', 'admin_dispute_release', 'admin_dispute_refund', 'late_payment_refund');

-- CreateEnum
CREATE TYPE "SettlementStatus" AS ENUM ('pending', 'processing', 'failed', 'succeeded');

-- CreateEnum
CREATE TYPE "DisputeDecision" AS ENUM ('release_to_supplier', 'refund_to_requester');

-- CreateEnum
CREATE TYPE "VerificationStatus" AS ENUM ('unsubmitted', 'pending', 'verified', 'rejected');

-- CreateEnum
CREATE TYPE "SubmissionType" AS ENUM ('initial', 'revision');

-- CreateEnum
CREATE TYPE "BusinessType" AS ENUM ('pabrik', 'toko', 'bengkel', 'lainnya');

-- CreateEnum
CREATE TYPE "SubmissionStatus" AS ENUM ('pending', 'approved', 'rejected');

-- CreateEnum
CREATE TYPE "RequesterType" AS ENUM ('umkm', 'pengrajin', 'pengepul', 'lainnya');

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('pemasok', 'peminta', 'admin');

-- AlterTable
ALTER TABLE "account" ALTER COLUMN "accessTokenExpiresAt" SET DATA TYPE TIMESTAMPTZ,
ALTER COLUMN "refreshTokenExpiresAt" SET DATA TYPE TIMESTAMPTZ,
ALTER COLUMN "createdAt" SET DATA TYPE TIMESTAMPTZ,
ALTER COLUMN "updatedAt" SET DATA TYPE TIMESTAMPTZ;

-- AlterTable
ALTER TABLE "session" ALTER COLUMN "expiresAt" SET DATA TYPE TIMESTAMPTZ,
ALTER COLUMN "createdAt" SET DATA TYPE TIMESTAMPTZ,
ALTER COLUMN "updatedAt" SET DATA TYPE TIMESTAMPTZ;

-- AlterTable
ALTER TABLE "user" ADD COLUMN     "role" "UserRole" NOT NULL DEFAULT 'peminta',
ALTER COLUMN "createdAt" SET DATA TYPE TIMESTAMPTZ,
ALTER COLUMN "updatedAt" SET DATA TYPE TIMESTAMPTZ;

-- AlterTable
ALTER TABLE "verification" ALTER COLUMN "expiresAt" SET DATA TYPE TIMESTAMPTZ,
ALTER COLUMN "createdAt" SET DATA TYPE TIMESTAMPTZ,
ALTER COLUMN "updatedAt" SET DATA TYPE TIMESTAMPTZ;

-- CreateTable
CREATE TABLE "free_requests" (
    "id" UUID NOT NULL,
    "listing_id" UUID NOT NULL,
    "supplier_user_id" TEXT NOT NULL,
    "requester_user_id" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "note" VARCHAR(300),
    "listing_title_snapshot" VARCHAR(150) NOT NULL,
    "listing_unit_snapshot" VARCHAR(30) NOT NULL,
    "requester_name_snapshot" VARCHAR(100) NOT NULL,
    "requester_type_snapshot" VARCHAR(30) NOT NULL,
    "requester_regency_name_snapshot" VARCHAR(100) NOT NULL,
    "requester_district_name_snapshot" VARCHAR(100) NOT NULL,
    "requester_whatsapp_snapshot" VARCHAR(20) NOT NULL,
    "status" "FreeRequestStatus" NOT NULL DEFAULT 'pending',
    "rejection_reason" VARCHAR(300),
    "expires_at" TIMESTAMPTZ NOT NULL,
    "decided_at" TIMESTAMPTZ,
    "cancelled_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "free_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "free_request_status_history" (
    "id" UUID NOT NULL,
    "free_request_id" UUID NOT NULL,
    "actor_type" "ActorType" NOT NULL,
    "actor_user_id" TEXT,
    "from_status" "FreeRequestStatus",
    "to_status" "FreeRequestStatus" NOT NULL,
    "system_reason" VARCHAR(255),
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "free_request_status_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" UUID NOT NULL,
    "recipient_user_id" TEXT NOT NULL,
    "category" VARCHAR(64) NOT NULL,
    "entity_type" "NotificationEntityType" NOT NULL,
    "entity_id" UUID NOT NULL,
    "dedup_key" VARCHAR(128),
    "title" VARCHAR(150) NOT NULL,
    "body" VARCHAR(500) NOT NULL,
    "aggregated_count" INTEGER NOT NULL DEFAULT 1,
    "is_read" BOOLEAN NOT NULL DEFAULT false,
    "read_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rate_limit_buckets" (
    "bucket_key" VARCHAR(191) NOT NULL,
    "hit_count" INTEGER NOT NULL,
    "window_ends_at" TIMESTAMPTZ NOT NULL,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "rate_limit_buckets_pkey" PRIMARY KEY ("bucket_key")
);

-- CreateTable
CREATE TABLE "listings" (
    "id" UUID NOT NULL,
    "supplier_user_id" TEXT NOT NULL,
    "category" "ListingCategory" NOT NULL,
    "listing_type" "ListingType" NOT NULL,
    "title" VARCHAR(150) NOT NULL,
    "description" TEXT NOT NULL,
    "stock_quantity" INTEGER NOT NULL,
    "unit" VARCHAR(30) NOT NULL,
    "price_per_unit" BIGINT,
    "regency_id" VARCHAR(16) NOT NULL,
    "district_id" VARCHAR(16) NOT NULL,
    "status" "ListingStatus" NOT NULL DEFAULT 'active',
    "version" INTEGER NOT NULL DEFAULT 1,
    "closed_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "listings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "listing_photos" (
    "id" UUID NOT NULL,
    "listing_id" UUID NOT NULL,
    "storage_key" VARCHAR(255) NOT NULL,
    "mime_type" VARCHAR(64) NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "sort_order" SMALLINT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "listing_photos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "orders" (
    "id" UUID NOT NULL,
    "order_code" VARCHAR(32) NOT NULL,
    "listing_id" UUID NOT NULL,
    "supplier_user_id" TEXT NOT NULL,
    "requester_user_id" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unit_price_snapshot" BIGINT NOT NULL,
    "total_amount" BIGINT NOT NULL,
    "listing_title_snapshot" VARCHAR(150) NOT NULL,
    "listing_unit_snapshot" VARCHAR(30) NOT NULL,
    "requester_name_snapshot" VARCHAR(100) NOT NULL,
    "requester_type_snapshot" VARCHAR(30) NOT NULL,
    "requester_regency_name_snapshot" VARCHAR(100) NOT NULL,
    "requester_district_name_snapshot" VARCHAR(100) NOT NULL,
    "requester_whatsapp_snapshot" VARCHAR(20) NOT NULL,
    "status" "OrderStatus" NOT NULL DEFAULT 'pending_payment',
    "payment_expires_at" TIMESTAMPTZ NOT NULL,
    "paid_at" TIMESTAMPTZ,
    "auto_confirm_at" TIMESTAMPTZ,
    "completed_at" TIMESTAMPTZ,
    "cancelled_at" TIMESTAMPTZ,
    "cancel_reason" VARCHAR(300),
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_transactions" (
    "id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "provider" VARCHAR(32) NOT NULL,
    "provider_reference_id" VARCHAR(128),
    "idempotency_key" VARCHAR(128) NOT NULL,
    "amount" BIGINT NOT NULL,
    "status" "PaymentStatus" NOT NULL DEFAULT 'initiated',
    "checkout_url" TEXT,
    "paid_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "payment_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "escrow_settlements" (
    "id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "settlement_type" "SettlementType" NOT NULL,
    "trigger_source" "SettlementTrigger" NOT NULL,
    "amount" BIGINT NOT NULL,
    "status" "SettlementStatus" NOT NULL DEFAULT 'pending',
    "idempotency_key" VARCHAR(128) NOT NULL,
    "provider_reference_id" VARCHAR(128),
    "retry_count" SMALLINT NOT NULL DEFAULT 0,
    "last_error_code" VARCHAR(64),
    "settled_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "escrow_settlements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_disputes" (
    "id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "requester_user_id" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "decision" "DisputeDecision",
    "decision_note" VARCHAR(500),
    "decided_by_admin_id" TEXT,
    "decided_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "order_disputes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "webhook_events" (
    "id" UUID NOT NULL,
    "provider" VARCHAR(32) NOT NULL,
    "provider_event_id" VARCHAR(128) NOT NULL,
    "event_type" VARCHAR(64) NOT NULL,
    "payload_sha256" CHAR(64) NOT NULL,
    "processed_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "webhook_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "supplier_profiles" (
    "id" UUID NOT NULL,
    "user_id" TEXT NOT NULL,
    "verification_status" "VerificationStatus" NOT NULL DEFAULT 'unsubmitted',
    "active_submission_id" UUID,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "supplier_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "supplier_profile_submissions" (
    "id" UUID NOT NULL,
    "supplier_profile_id" UUID NOT NULL,
    "submission_type" "SubmissionType" NOT NULL,
    "business_name" VARCHAR(100) NOT NULL,
    "business_type" "BusinessType" NOT NULL,
    "regency_id" VARCHAR(16) NOT NULL,
    "district_id" VARCHAR(16) NOT NULL,
    "whatsapp_number" VARCHAR(20) NOT NULL,
    "payout_channel" VARCHAR(50) NOT NULL,
    "payout_account_number" VARCHAR(50) NOT NULL,
    "payout_account_holder" VARCHAR(100) NOT NULL,
    "status" "SubmissionStatus" NOT NULL DEFAULT 'pending',
    "reviewed_by_admin_id" TEXT,
    "reviewed_at" TIMESTAMPTZ,
    "rejection_reason" VARCHAR(500),
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "supplier_profile_submissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "verification_files" (
    "id" UUID NOT NULL,
    "owner_user_id" TEXT NOT NULL,
    "storage_key" VARCHAR(255) NOT NULL,
    "mime_type" VARCHAR(64) NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "sha256_hash" CHAR(64) NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "verification_files_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "submission_files" (
    "submission_id" UUID NOT NULL,
    "file_id" UUID NOT NULL,
    "sort_order" SMALLINT NOT NULL,

    CONSTRAINT "submission_files_pkey" PRIMARY KEY ("submission_id","file_id")
);

-- CreateTable
CREATE TABLE "requester_profiles" (
    "id" UUID NOT NULL,
    "user_id" TEXT NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "requester_type" "RequesterType" NOT NULL,
    "regency_id" VARCHAR(16) NOT NULL,
    "district_id" VARCHAR(16) NOT NULL,
    "whatsapp_number" VARCHAR(20) NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "requester_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "regencies" (
    "id" VARCHAR(16) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "regencies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "districts" (
    "id" VARCHAR(16) NOT NULL,
    "regency_id" VARCHAR(16) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "districts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "free_requests_supplier_user_id_status_idx" ON "free_requests"("supplier_user_id", "status");

-- CreateIndex
CREATE INDEX "free_requests_requester_user_id_status_idx" ON "free_requests"("requester_user_id", "status");

-- CreateIndex
CREATE INDEX "free_requests_status_expires_at_idx" ON "free_requests"("status", "expires_at");

-- CreateIndex
CREATE INDEX "free_request_status_history_free_request_id_created_at_idx" ON "free_request_status_history"("free_request_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "notifications_dedup_key_key" ON "notifications"("dedup_key");

-- CreateIndex
CREATE INDEX "notifications_recipient_user_id_is_read_created_at_idx" ON "notifications"("recipient_user_id", "is_read", "created_at" DESC);

-- CreateIndex
CREATE INDEX "rate_limit_buckets_window_ends_at_idx" ON "rate_limit_buckets"("window_ends_at");

-- CreateIndex
CREATE INDEX "listings_status_created_at_idx" ON "listings"("status", "created_at" DESC);

-- CreateIndex
CREATE INDEX "listings_supplier_user_id_status_idx" ON "listings"("supplier_user_id", "status");

-- CreateIndex
CREATE INDEX "listings_regency_id_district_id_status_idx" ON "listings"("regency_id", "district_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "listing_photos_storage_key_key" ON "listing_photos"("storage_key");

-- CreateIndex
CREATE INDEX "listing_photos_listing_id_idx" ON "listing_photos"("listing_id");

-- CreateIndex
CREATE UNIQUE INDEX "orders_order_code_key" ON "orders"("order_code");

-- CreateIndex
CREATE INDEX "orders_supplier_user_id_status_idx" ON "orders"("supplier_user_id", "status");

-- CreateIndex
CREATE INDEX "orders_requester_user_id_status_idx" ON "orders"("requester_user_id", "status");

-- CreateIndex
CREATE INDEX "orders_status_payment_expires_at_idx" ON "orders"("status", "payment_expires_at");

-- CreateIndex
CREATE INDEX "orders_status_auto_confirm_at_idx" ON "orders"("status", "auto_confirm_at");

-- CreateIndex
CREATE UNIQUE INDEX "payment_transactions_provider_reference_id_key" ON "payment_transactions"("provider_reference_id");

-- CreateIndex
CREATE UNIQUE INDEX "payment_transactions_idempotency_key_key" ON "payment_transactions"("idempotency_key");

-- CreateIndex
CREATE INDEX "payment_transactions_order_id_idx" ON "payment_transactions"("order_id");

-- CreateIndex
CREATE UNIQUE INDEX "escrow_settlements_order_id_key" ON "escrow_settlements"("order_id");

-- CreateIndex
CREATE UNIQUE INDEX "escrow_settlements_idempotency_key_key" ON "escrow_settlements"("idempotency_key");

-- CreateIndex
CREATE UNIQUE INDEX "escrow_settlements_provider_reference_id_key" ON "escrow_settlements"("provider_reference_id");

-- CreateIndex
CREATE INDEX "escrow_settlements_status_idx" ON "escrow_settlements"("status");

-- CreateIndex
CREATE UNIQUE INDEX "order_disputes_order_id_key" ON "order_disputes"("order_id");

-- CreateIndex
CREATE UNIQUE INDEX "webhook_events_provider_provider_event_id_key" ON "webhook_events"("provider", "provider_event_id");

-- CreateIndex
CREATE UNIQUE INDEX "supplier_profiles_user_id_key" ON "supplier_profiles"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "supplier_profiles_active_submission_id_key" ON "supplier_profiles"("active_submission_id");

-- CreateIndex
CREATE INDEX "supplier_profile_submissions_supplier_profile_id_idx" ON "supplier_profile_submissions"("supplier_profile_id");

-- CreateIndex
CREATE INDEX "supplier_profile_submissions_status_idx" ON "supplier_profile_submissions"("status");

-- CreateIndex
CREATE UNIQUE INDEX "verification_files_storage_key_key" ON "verification_files"("storage_key");

-- CreateIndex
CREATE INDEX "verification_files_owner_user_id_idx" ON "verification_files"("owner_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "requester_profiles_user_id_key" ON "requester_profiles"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "regencies_name_key" ON "regencies"("name");

-- CreateIndex
CREATE UNIQUE INDEX "districts_regency_id_name_key" ON "districts"("regency_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "districts_id_regency_id_key" ON "districts"("id", "regency_id");

-- AddForeignKey
ALTER TABLE "free_requests" ADD CONSTRAINT "free_requests_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "listings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "free_requests" ADD CONSTRAINT "free_requests_supplier_user_id_fkey" FOREIGN KEY ("supplier_user_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "free_requests" ADD CONSTRAINT "free_requests_requester_user_id_fkey" FOREIGN KEY ("requester_user_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "free_request_status_history" ADD CONSTRAINT "free_request_status_history_free_request_id_fkey" FOREIGN KEY ("free_request_id") REFERENCES "free_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "free_request_status_history" ADD CONSTRAINT "free_request_status_history_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_recipient_user_id_fkey" FOREIGN KEY ("recipient_user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "listings" ADD CONSTRAINT "listings_supplier_user_id_fkey" FOREIGN KEY ("supplier_user_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "listings" ADD CONSTRAINT "listings_regency_id_fkey" FOREIGN KEY ("regency_id") REFERENCES "regencies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "listings" ADD CONSTRAINT "listings_district_id_fkey" FOREIGN KEY ("district_id") REFERENCES "districts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "listing_photos" ADD CONSTRAINT "listing_photos_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "listings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "listings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_supplier_user_id_fkey" FOREIGN KEY ("supplier_user_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_requester_user_id_fkey" FOREIGN KEY ("requester_user_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_transactions" ADD CONSTRAINT "payment_transactions_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "escrow_settlements" ADD CONSTRAINT "escrow_settlements_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_disputes" ADD CONSTRAINT "order_disputes_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_disputes" ADD CONSTRAINT "order_disputes_requester_user_id_fkey" FOREIGN KEY ("requester_user_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_disputes" ADD CONSTRAINT "order_disputes_decided_by_admin_id_fkey" FOREIGN KEY ("decided_by_admin_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supplier_profiles" ADD CONSTRAINT "supplier_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supplier_profiles" ADD CONSTRAINT "supplier_profiles_active_submission_id_fkey" FOREIGN KEY ("active_submission_id") REFERENCES "supplier_profile_submissions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supplier_profile_submissions" ADD CONSTRAINT "supplier_profile_submissions_supplier_profile_id_fkey" FOREIGN KEY ("supplier_profile_id") REFERENCES "supplier_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supplier_profile_submissions" ADD CONSTRAINT "supplier_profile_submissions_regency_id_fkey" FOREIGN KEY ("regency_id") REFERENCES "regencies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supplier_profile_submissions" ADD CONSTRAINT "supplier_profile_submissions_district_id_fkey" FOREIGN KEY ("district_id") REFERENCES "districts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supplier_profile_submissions" ADD CONSTRAINT "supplier_profile_submissions_reviewed_by_admin_id_fkey" FOREIGN KEY ("reviewed_by_admin_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verification_files" ADD CONSTRAINT "verification_files_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "submission_files" ADD CONSTRAINT "submission_files_submission_id_fkey" FOREIGN KEY ("submission_id") REFERENCES "supplier_profile_submissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "submission_files" ADD CONSTRAINT "submission_files_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "verification_files"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "requester_profiles" ADD CONSTRAINT "requester_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "requester_profiles" ADD CONSTRAINT "requester_profiles_regency_id_fkey" FOREIGN KEY ("regency_id") REFERENCES "regencies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "requester_profiles" ADD CONSTRAINT "requester_profiles_district_id_fkey" FOREIGN KEY ("district_id") REFERENCES "districts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "districts" ADD CONSTRAINT "districts_regency_id_fkey" FOREIGN KEY ("regency_id") REFERENCES "regencies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
