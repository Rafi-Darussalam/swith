-- AlterEnum
ALTER TYPE "ListingCategory" ADD VALUE 'bahan_sisa_makanan';

-- CreateEnum
CREATE TYPE "FoodUsage" AS ENUM ('konsumsi_manusia', 'olahan_lanjut', 'pakan_atau_kompos');

-- CreateEnum
CREATE TYPE "FoodStorageCondition" AS ENUM ('suhu_ruang', 'chiller', 'freezer');

-- CreateEnum
CREATE TYPE "FoodPackagingCondition" AS ENUM ('tersegel', 'repack', 'curah');

-- CreateEnum
CREATE TYPE "FoodHalalStatus" AS ENUM ('halal', 'non_halal', 'tidak_diketahui');

-- AlterTable
ALTER TABLE "listings"
ADD COLUMN "food_usage" "FoodUsage",
ADD COLUMN "food_expires_at" TIMESTAMPTZ,
ADD COLUMN "food_storage_condition" "FoodStorageCondition",
ADD COLUMN "food_packaging_condition" "FoodPackagingCondition",
ADD COLUMN "food_halal_status" "FoodHalalStatus",
ADD COLUMN "food_pickup_window" VARCHAR(120),
ADD COLUMN "food_safety_confirmed_at" TIMESTAMPTZ;

-- CreateIndex
CREATE INDEX "listings_status_food_expires_at_idx" ON "listings"("status", "food_expires_at");
