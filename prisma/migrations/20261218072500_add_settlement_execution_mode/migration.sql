-- CreateEnum
CREATE TYPE "SettlementExecutionMode" AS ENUM ('provider', 'simulation');

-- AlterTable
ALTER TABLE "escrow_settlements" ADD COLUMN "execution_mode" "SettlementExecutionMode" NOT NULL DEFAULT 'provider';
