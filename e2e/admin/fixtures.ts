import { randomUUID } from "node:crypto";

import type { Page } from "@playwright/test";
import { expect } from "@playwright/test";
import { hashPassword } from "better-auth/crypto";
import { Pool } from "pg";

const DEFAULT_TEST_DB_URL =
  "postgresql://postgres:postgres@localhost:5432/swith_test?schema=public";

export const E2E_PASSWORD = "AdminTestPassword123!";

export interface AdminE2EFixture {
  runTag: string;
  regencyId: string;
  districtId: string;
  admin: { id: string; email: string; password: string };
  nonAdmin: { id: string; email: string; password: string };
  supplierA: { id: string; submissionId: string; businessName: string };
  supplierB: { id: string; submissionId: string; businessName: string };
  payoutDispute: { id: string; orderId: string; orderCode: string };
  refundDispute: { id: string; orderId: string; orderCode: string };
  failedSettlementDispute: {
    id: string;
    orderId: string;
    orderCode: string;
    settlementId: string;
  };
  cleanup: () => Promise<void>;
}

const getTestPool = () =>
  new Pool({
    connectionString: process.env.TEST_DATABASE_URL ?? DEFAULT_TEST_DB_URL,
  });

export const createAdminE2EFixture = async (
  scope: string,
): Promise<AdminE2EFixture> => {
  const pool = getTestPool();
  const runTag = `${scope}-${randomUUID().slice(0, 8)}`;
  const now = new Date();
  const passwordHash = await hashPassword(E2E_PASSWORD);

  const regencyId = `e2e-r-${runTag}`.slice(0, 16);
  const districtId = `e2e-d-${runTag}`.slice(0, 16);

  const adminId = `e2e-adm-${runTag}`;
  const adminEmail = `admin-${runTag}@swith.test`;

  const nonAdminId = `e2e-req-${runTag}`;
  const nonAdminEmail = `peminta-${runTag}@swith.test`;

  const supplierAId = `e2e-supa-${runTag}`;
  const supplierBId = `e2e-supb-${runTag}`;

  const supplierAProfileId = randomUUID();
  const supplierBProfileId = randomUUID();
  const submissionAId = randomUUID();
  const submissionBId = randomUUID();

  const listingId = randomUUID();
  const payoutOrderId = randomUUID();
  const refundOrderId = randomUUID();
  const failedOrderId = randomUUID();

  const payoutDisputeId = randomUUID();
  const refundDisputeId = randomUUID();
  const failedDisputeId = randomUUID();
  const failedSettlementId = randomUUID();

  const payoutOrderCode = `SW-E2E-P-${runTag.slice(-6).toUpperCase()}`;
  const refundOrderCode = `SW-E2E-R-${runTag.slice(-6).toUpperCase()}`;
  const failedOrderCode = `SW-E2E-F-${runTag.slice(-6).toUpperCase()}`;

  const businessNameA = `PT Sisa Jaya ${runTag.slice(-4)}`;
  const businessNameB = `CV Bahan Makmur ${runTag.slice(-4)}`;

  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    await client.query(`DELETE FROM "rate_limit_buckets"`);

    await client.query(
      `INSERT INTO "regencies" ("id", "name", "is_active") VALUES ($1, $2, true)`,
      [regencyId, `Kabupaten ${runTag}`],
    );
    await client.query(
      `INSERT INTO "districts" ("id", "regency_id", "name", "is_active") VALUES ($1, $2, $3, true)`,
      [districtId, regencyId, `Kecamatan ${runTag}`],
    );

    const users = [
      { id: adminId, name: "Admin E2E", email: adminEmail, role: "admin" },
      {
        id: nonAdminId,
        name: "Peminta E2E",
        email: nonAdminEmail,
        role: "peminta",
      },
      {
        id: supplierAId,
        name: "Pemasok A E2E",
        email: `supa-${runTag}@swith.test`,
        role: "pemasok",
      },
      {
        id: supplierBId,
        name: "Pemasok B E2E",
        email: `supb-${runTag}@swith.test`,
        role: "pemasok",
      },
    ];

    for (const user of users) {
      await client.query(
        `INSERT INTO "user" ("id", "name", "email", "emailVerified", "role", "createdAt", "updatedAt")
         VALUES ($1, $2, $3, true, $4, $5, $5)`,
        [user.id, user.name, user.email, user.role, now],
      );
      await client.query(
        `INSERT INTO "account" ("id", "accountId", "providerId", "userId", "password", "createdAt", "updatedAt")
         VALUES ($1, $2, 'credential', $3, $4, $5, $5)`,
        [randomUUID(), user.id, user.id, passwordHash, now],
      );
    }

    await client.query(
      `INSERT INTO "supplier_profiles" ("id", "user_id", "verification_status", "created_at", "updated_at")
       VALUES ($1, $2, 'pending', $3, $3), ($4, $5, 'pending', $3, $3)`,
      [supplierAProfileId, supplierAId, now, supplierBProfileId, supplierBId],
    );

    await client.query(
      `INSERT INTO "supplier_profile_submissions" (
        "id", "supplier_profile_id", "submission_type", "business_name", "business_type",
        "regency_id", "district_id", "whatsapp_number",
        "payout_channel", "payout_account_number", "payout_account_holder",
        "status", "created_at"
      ) VALUES
        ($1, $2, 'initial', $3, 'pabrik', $4, $5, '6281234567890', 'BCA', '1234567890', 'Pemasok A', 'pending', $6),
        ($7, $8, 'initial', $9, 'toko', $4, $5, '6281234567891', 'BRI', '0987654321', 'Pemasok B', 'pending', $6)`,
      [
        submissionAId,
        supplierAProfileId,
        businessNameA,
        regencyId,
        districtId,
        now,
        submissionBId,
        supplierBProfileId,
        businessNameB,
      ],
    );

    await client.query(
      `INSERT INTO "listings" (
        "id", "supplier_user_id", "category", "listing_type", "title", "description",
        "stock_quantity", "unit", "price_per_unit", "regency_id", "district_id",
        "status", "created_at", "updated_at"
      ) VALUES ($1, $2, 'bahan_sisa_produksi', 'paid', 'Kain Sisa E2E', 'Deskripsi E2E', 10, 'kg', 25000, $3, $4, 'active', $5, $5)`,
      [listingId, supplierAId, regencyId, districtId, now],
    );

    const orders = [
      { id: payoutOrderId, code: payoutOrderCode },
      { id: refundOrderId, code: refundOrderCode },
      { id: failedOrderId, code: failedOrderCode },
    ];

    for (const order of orders) {
      await client.query(
        `INSERT INTO "orders" (
          "id", "order_code", "listing_id", "supplier_user_id", "requester_user_id",
          "quantity", "unit_price_snapshot", "total_amount",
          "listing_title_snapshot", "listing_unit_snapshot",
          "requester_name_snapshot", "requester_type_snapshot",
          "requester_regency_name_snapshot", "requester_district_name_snapshot",
          "requester_whatsapp_snapshot", "status", "payment_expires_at", "paid_at",
          "created_at", "updated_at"
        ) VALUES (
          $1, $2, $3, $4, $5, 2, 25000, 50000, 'Kain Sisa E2E', 'kg',
          'Peminta E2E', 'umkm', 'Kabupaten E2E', 'Kecamatan E2E',
          '6281234567899', 'disputed', $6, $7, $7, $7
        )`,
        [
          order.id,
          order.code,
          listingId,
          supplierAId,
          nonAdminId,
          new Date(now.getTime() + 3600_000),
          now,
        ],
      );
    }

    await client.query(
      `INSERT INTO "order_disputes" ("id", "order_id", "requester_user_id", "reason", "created_at")
       VALUES
         ($1, $2, $3, 'Barang sesuai tapi terlambat kirim', $4),
         ($5, $6, $3, 'Barang rusak saat diterima', $4)`,
      [
        payoutDisputeId,
        payoutOrderId,
        nonAdminId,
        now,
        refundDisputeId,
        refundOrderId,
      ],
    );

    await client.query(
      `INSERT INTO "order_disputes" (
        "id", "order_id", "requester_user_id", "reason",
        "decision", "decision_note", "decided_by_admin_id", "decided_at", "created_at"
      ) VALUES ($1, $2, $3, 'Settlement gagal sebelumnya', 'refund_to_requester', 'Perlu retry', $4, $5, $5)`,
      [failedDisputeId, failedOrderId, nonAdminId, adminId, now],
    );

    await client.query(
      `INSERT INTO "escrow_settlements" (
        "id", "order_id", "settlement_type", "trigger_source", "amount",
        "status", "execution_mode", "idempotency_key", "retry_count", "last_error_code",
        "created_at", "updated_at"
      ) VALUES ($1, $2, 'refund', 'admin_dispute_refund', 50000, 'failed', 'provider', $3, 1, 'PROVIDER_SETTLEMENT_FAILED', $4, $4)`,
      [
        failedSettlementId,
        failedOrderId,
        `dispute:${failedOrderId}:refund`,
        now,
      ],
    );

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
    await pool.end();
  }

  const cleanup = async () => {
    const cleanupPool = getTestPool();

    try {
      await cleanupPool.query(
        `DELETE FROM "rate_limit_buckets" WHERE "bucket_key" LIKE $1`,
        [`%${adminId}%`],
      );
      await cleanupPool.query(
        `DELETE FROM "notifications" WHERE "recipient_user_id" = ANY($1::text[])`,
        [[adminId, nonAdminId, supplierAId, supplierBId]],
      );
      await cleanupPool.query(
        `DELETE FROM "orders" WHERE "supplier_user_id" = $1`,
        [supplierAId],
      );
      await cleanupPool.query(`DELETE FROM "listings" WHERE "id" = $1`, [
        listingId,
      ]);
      await cleanupPool.query(
        `DELETE FROM "user" WHERE "id" = ANY($1::text[])`,
        [[adminId, nonAdminId, supplierAId, supplierBId]],
      );
      await cleanupPool.query(`DELETE FROM "districts" WHERE "id" = $1`, [
        districtId,
      ]);
      await cleanupPool.query(`DELETE FROM "regencies" WHERE "id" = $1`, [
        regencyId,
      ]);
    } finally {
      await cleanupPool.end();
    }
  };

  return {
    runTag,
    regencyId,
    districtId,
    admin: { id: adminId, email: adminEmail, password: E2E_PASSWORD },
    nonAdmin: { id: nonAdminId, email: nonAdminEmail, password: E2E_PASSWORD },
    supplierA: {
      id: supplierAId,
      submissionId: submissionAId,
      businessName: businessNameA,
    },
    supplierB: {
      id: supplierBId,
      submissionId: submissionBId,
      businessName: businessNameB,
    },
    payoutDispute: {
      id: payoutDisputeId,
      orderId: payoutOrderId,
      orderCode: payoutOrderCode,
    },
    refundDispute: {
      id: refundDisputeId,
      orderId: refundOrderId,
      orderCode: refundOrderCode,
    },
    failedSettlementDispute: {
      id: failedDisputeId,
      orderId: failedOrderId,
      orderCode: failedOrderCode,
      settlementId: failedSettlementId,
    },
    cleanup,
  };
};

export const loginViaForm = async (
  page: Page,
  email: string,
  password: string,
) => {
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Kata Sandi", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Masuk" }).click();
};

export const loginAsAdmin = async (page: Page, fixture: AdminE2EFixture) => {
  await page.goto("/login");
  await loginViaForm(page, fixture.admin.email, fixture.admin.password);
  await expect(page).toHaveURL(/\/admin$/u, { timeout: 20_000 });
};
