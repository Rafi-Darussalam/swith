import { randomUUID } from "node:crypto";

import type { APIRequestContext, Cookie, Page } from "@playwright/test";
import { hashPassword } from "better-auth/crypto";
import { Pool } from "pg";

const DEFAULT_E2E_DB_URL =
  process.env.DATABASE_URL ?? "postgresql://ci:ci@localhost:5432/swith_e2e";

let cachedPool: Pool | undefined;

const getPool = () => {
  if (cachedPool !== undefined) {
    return cachedPool;
  }

  cachedPool = new Pool({
    connectionString: DEFAULT_E2E_DB_URL,
  });

  return cachedPool;
};

export const disconnectE2eDb = async () => {
  if (cachedPool === undefined) {
    return;
  }

  await cachedPool.end();
  cachedPool = undefined;
};

export interface E2eAccount {
  id: string;
  email: string;
  password: string;
  name: string;
}

export interface E4SeedWorld {
  runTag: string;
  regencyId: string;
  districtId: string;
  completeRequester: E2eAccount;
  incompleteRequester: E2eAccount;
  verifiedSupplier: E2eAccount;
  otherSupplier: E2eAccount;
  primaryListingId: string;
  priceChangeListingId: string;
  otherSupplierListingId: string;
  otherSupplierOrderId: string;
}

const seedAccountInDb = async (params: {
  email: string;
  password: string;
  passwordHash: string;
  name: string;
  role: "peminta" | "pemasok";
}): Promise<E2eAccount> => {
  const pool = getPool();
  const userId = randomUUID();
  const accountRowId = randomUUID();

  await pool.query(
    `INSERT INTO "user" ("id", "name", "email", "emailVerified", "role", "createdAt", "updatedAt")
     VALUES ($1, $2, $3, false, $4, NOW(), NOW())`,
    [userId, params.name, params.email, params.role],
  );

  await pool.query(
    `INSERT INTO "account" ("id", "accountId", "providerId", "userId", "password", "createdAt", "updatedAt")
     VALUES ($1, $2, 'credential', $3, $4, NOW(), NOW())`,
    [accountRowId, userId, userId, params.passwordHash],
  );

  return {
    id: userId,
    email: params.email,
    password: params.password,
    name: params.name,
  };
};

const cachedAccountCookies = new Map<string, Cookie[]>();

export const loginAsAccount = async (page: Page, account: E2eAccount) => {
  const existingCookies = cachedAccountCookies.get(account.id);

  if (existingCookies !== undefined) {
    await page.context().clearCookies();
    await page.context().addCookies(existingCookies);

    return;
  }

  const pool = getPool();

  await pool.query(`DELETE FROM "rate_limit_buckets"`);
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByLabel("Email").fill(account.email);
  await page
    .getByRole("textbox", { name: "Kata Sandi" })
    .fill(account.password);
  await Promise.all([
    page.waitForResponse(
      (response) =>
        response.url().includes("/api/auth/sign-in/email") &&
        response.status() === 200,
    ),
    page.getByRole("button", { name: "Masuk" }).click(),
  ]);
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));

  const cookies = await page.context().cookies();

  cachedAccountCookies.set(account.id, cookies);
};

export const seedE4World = async (runTag: string): Promise<E4SeedWorld> => {
  const pool = getPool();
  const password = "SwithE2ePassword!123";
  const passwordHash = await hashPassword(password);
  const regencyId = `r-${runTag}`;
  const districtId = `d-${runTag}`;

  await pool.query(
    `INSERT INTO "regencies" ("id", "name", "is_active") VALUES ($1, $2, true)`,
    [regencyId, `Kota Bandung ${runTag}`],
  );
  await pool.query(
    `INSERT INTO "districts" ("id", "regency_id", "name", "is_active") VALUES ($1, $2, $3, true)`,
    [districtId, regencyId, `Coblong ${runTag}`],
  );

  const completeRequester = await seedAccountInDb({
    email: `e4-req-complete-${runTag}@example.test`,
    password,
    passwordHash,
    name: "Peminta Lengkap E2E",
    role: "peminta",
  });

  const incompleteRequester = await seedAccountInDb({
    email: `e4-req-incomplete-${runTag}@example.test`,
    password,
    passwordHash,
    name: "Peminta Belum Lengkap E2E",
    role: "peminta",
  });

  const verifiedSupplier = await seedAccountInDb({
    email: `e4-sup-verified-${runTag}@example.test`,
    password,
    passwordHash,
    name: "Pemasok Terverifikasi E2E",
    role: "pemasok",
  });

  const otherSupplier = await seedAccountInDb({
    email: `e4-sup-other-${runTag}@example.test`,
    password,
    passwordHash,
    name: "Pemasok Lain E2E",
    role: "pemasok",
  });

  await pool.query(
    `INSERT INTO "requester_profiles" ("id", "user_id", "name", "requester_type", "regency_id", "district_id", "whatsapp_number", "created_at", "updated_at")
     VALUES ($1::uuid, $2, $3, 'umkm', $4, $5, '6281234567890', NOW(), NOW())`,
    [
      randomUUID(),
      completeRequester.id,
      completeRequester.name,
      regencyId,
      districtId,
    ],
  );

  for (const supplier of [
    {
      account: verifiedSupplier,
      businessName: `CV Sirkular Utama ${runTag}`,
      whatsappNumber: "6281111111111",
    },
    {
      account: otherSupplier,
      businessName: `PT Pemasok Lain ${runTag}`,
      whatsappNumber: "6282222222222",
    },
  ]) {
    const profileRes = await pool.query<{ id: string }>(
      `INSERT INTO "supplier_profiles" ("id", "user_id", "verification_status", "created_at", "updated_at")
       VALUES ($1::uuid, $2, 'verified', NOW(), NOW())
       ON CONFLICT ("user_id") DO UPDATE SET "verification_status" = 'verified', "updated_at" = NOW()
       RETURNING "id"`,
      [randomUUID(), supplier.account.id],
    );
    const profileId = profileRes.rows[0].id;
    const submissionId = randomUUID();

    await pool.query(
      `INSERT INTO "supplier_profile_submissions" (
         "id", "supplier_profile_id", "submission_type", "business_name", "business_type",
         "regency_id", "district_id", "whatsapp_number", "payout_channel",
         "payout_account_number", "payout_account_holder", "status", "created_at"
       ) VALUES ($1::uuid, $2::uuid, 'initial', $3, 'pabrik', $4, $5, $6, 'BCA', '1234567890', $7, 'approved', NOW())`,
      [
        submissionId,
        profileId,
        supplier.businessName,
        regencyId,
        districtId,
        supplier.whatsappNumber,
        supplier.businessName,
      ],
    );

    await pool.query(
      `UPDATE "supplier_profiles" SET "active_submission_id" = $1::uuid, "updated_at" = NOW() WHERE "id" = $2::uuid`,
      [submissionId, profileId],
    );
  }

  const primaryListingId = randomUUID();
  const priceChangeListingId = randomUUID();
  const otherSupplierListingId = randomUUID();
  const otherSupplierOrderId = randomUUID();

  await pool.query(
    `INSERT INTO "listings" (
       "id", "supplier_user_id", "category", "listing_type", "title", "description",
       "stock_quantity", "unit", "price_per_unit", "regency_id", "district_id", "status", "created_at", "updated_at"
     ) VALUES ($1::uuid, $2, 'bahan_sisa_produksi', 'paid', $3, 'Kain katun kualitas produksi untuk pengujian E2E E4.', 20, 'kg', 25000, $4, $5, 'active', NOW(), NOW())`,
    [
      primaryListingId,
      verifiedSupplier.id,
      `Kain Katun Surplus ${runTag}`,
      regencyId,
      districtId,
    ],
  );

  await pool.query(
    `INSERT INTO "listings" (
       "id", "supplier_user_id", "category", "listing_type", "title", "description",
       "stock_quantity", "unit", "price_per_unit", "regency_id", "district_id", "status", "created_at", "updated_at"
     ) VALUES ($1::uuid, $2, 'barang_berlebih', 'paid', $3, 'Kardus kemasan untuk uji deteksi perubahan harga.', 10, 'pcs', 10000, $4, $5, 'active', NOW(), NOW())`,
    [
      priceChangeListingId,
      verifiedSupplier.id,
      `Kardus Kemasan ${runTag}`,
      regencyId,
      districtId,
    ],
  );

  await pool.query(
    `INSERT INTO "listings" (
       "id", "supplier_user_id", "category", "listing_type", "title", "description",
       "stock_quantity", "unit", "price_per_unit", "regency_id", "district_id", "status", "created_at", "updated_at"
     ) VALUES ($1::uuid, $2, 'barang_bekas_layak_pakai', 'paid', $3, 'Barang milik pemasok lain untuk uji isolasi akses.', 15, 'unit', 50000, $4, $5, 'active', NOW(), NOW())`,
    [
      otherSupplierListingId,
      otherSupplier.id,
      `Palet Kayu ${runTag}`,
      regencyId,
      districtId,
    ],
  );

  await pool.query(
    `INSERT INTO "orders" (
       "id", "order_code", "listing_id", "supplier_user_id", "requester_user_id", "status",
       "quantity", "unit_price_snapshot", "total_amount", "listing_title_snapshot", "listing_unit_snapshot",
       "requester_name_snapshot", "requester_type_snapshot", "requester_regency_name_snapshot",
       "requester_district_name_snapshot", "requester_whatsapp_snapshot",
       "payment_expires_at", "completed_at", "created_at", "updated_at"
     ) VALUES (
       $1::uuid, $2, $3::uuid, $4, $5, 'completed',
       1, 50000, 50000, $6, 'unit',
       $7, 'umkm', $8, $9, '6281234567890',
       NOW() + INTERVAL '1 hour', NOW(), NOW(), NOW()
     )`,
    [
      otherSupplierOrderId,
      `SW-OTHER-${runTag.slice(0, 6).toUpperCase()}`,
      otherSupplierListingId,
      otherSupplier.id,
      completeRequester.id,
      `Palet Kayu ${runTag}`,
      completeRequester.name,
      `Kota Bandung ${runTag}`,
      `Coblong ${runTag}`,
    ],
  );

  return {
    runTag,
    regencyId,
    districtId,
    completeRequester,
    incompleteRequester,
    verifiedSupplier,
    otherSupplier,
    primaryListingId,
    priceChangeListingId,
    otherSupplierListingId,
    otherSupplierOrderId,
  };
};

export const updateListingPriceInDb = async (
  listingId: string,
  newPricePerUnit: number,
) => {
  const pool = getPool();

  await pool.query(
    `UPDATE "listings" SET "price_per_unit" = $1, "updated_at" = NOW() WHERE "id" = $2::uuid`,
    [newPricePerUnit, listingId],
  );
};

export const seedPaginationOrdersForSupplier = async (
  world: E4SeedWorld,
  count: number,
) => {
  const pool = getPool();
  const baseTime = Date.now() - count * 60_000;

  for (let index = 0; index < count; index += 1) {
    const createdAt = new Date(baseTime + index * 60_000);
    const expiresAt = new Date(createdAt.getTime() + 3_600_000);
    const completedAt = new Date(createdAt.getTime() + 60_000);

    await pool.query(
      `INSERT INTO "orders" (
         "id", "order_code", "listing_id", "supplier_user_id", "requester_user_id", "status",
         "quantity", "unit_price_snapshot", "total_amount", "listing_title_snapshot", "listing_unit_snapshot",
         "requester_name_snapshot", "requester_type_snapshot", "requester_regency_name_snapshot",
         "requester_district_name_snapshot", "requester_whatsapp_snapshot",
         "payment_expires_at", "completed_at", "created_at", "updated_at"
       ) VALUES (
         $1::uuid, $2, $3::uuid, $4, $5, 'completed',
         1, 25000, 25000, $6, 'kg',
         $7, 'umkm', $8, $9, '6281234567890',
         $10, $11, $12, $12
       )`,
      [
        randomUUID(),
        `SW-PAG-${world.runTag.slice(0, 4).toUpperCase()}-${String(index + 1).padStart(2, "0")}`,
        world.primaryListingId,
        world.verifiedSupplier.id,
        world.completeRequester.id,
        `Kain Katun Surplus ${world.runTag}`,
        world.completeRequester.name,
        `Kota Bandung ${world.runTag}`,
        `Coblong ${world.runTag}`,
        expiresAt,
        completedAt,
        createdAt,
      ],
    );
  }
};

export const sendSignedPaymentWebhook = async (
  request: APIRequestContext,
  params: {
    orderId: string;
    eventType: "payment.succeeded" | "payment.failed" | "payment.expired";
  },
) => {
  const pool = getPool();
  const orderRes = await pool.query<{
    id: string;
    total_amount: string;
    reference_id: string | null;
    provider_reference_id: string | null;
    payment_session_id: string | null;
    payment_request_id: string | null;
  }>(
    `SELECT o."id", o."total_amount", pt."reference_id", pt."provider_reference_id", pt."payment_session_id", pt."payment_request_id"
     FROM "orders" o
     JOIN "payment_transactions" pt ON pt."order_id" = o."id"
     WHERE o."id" = $1::uuid
     ORDER BY pt."created_at" DESC
     LIMIT 1`,
    [params.orderId],
  );

  const row = orderRes.rows.at(0);

  if (row === undefined) {
    throw new Error(`No payment transaction found for order ${params.orderId}`);
  }

  const webhookToken =
    process.env.XENDIT_WEBHOOK_TOKEN_PAYMENT ??
    "ci-only-webhook-secret-not-for-production";

  const providerRef =
    row.provider_reference_id ??
    row.payment_session_id ??
    row.reference_id ??
    `sbx_${params.orderId}`;

  const response = await request.post("/api/v1/webhooks/payment", {
    headers: {
      "x-callback-token": webhookToken,
    },
    data: {
      eventId: `e2e_evt_${randomUUID()}`,
      eventType: params.eventType,
      orderId: row.id,
      providerReferenceId: providerRef,
      ...(row.reference_id !== null ? { referenceId: row.reference_id } : {}),
      ...(row.payment_session_id !== null
        ? { paymentSessionId: row.payment_session_id }
        : {}),
      ...(row.payment_request_id !== null
        ? { paymentRequestId: row.payment_request_id }
        : {}),
      currency: "IDR",
      amount: Number(row.total_amount),
    },
  });

  if (!response.ok()) {
    throw new Error(
      `Webhook POST failed: ${response.status()} ${await response.text()}`,
    );
  }
};

export const cleanupE4World = async (world: E4SeedWorld) => {
  cachedAccountCookies.clear();
  const pool = getPool();
  const userIds = [
    world.completeRequester.id,
    world.incompleteRequester.id,
    world.verifiedSupplier.id,
    world.otherSupplier.id,
  ];

  await pool.query(
    `DELETE FROM "notifications" WHERE "recipient_user_id" = ANY($1::text[])`,
    [userIds],
  );
  await pool.query(
    `DELETE FROM "orders" WHERE "requester_user_id" = ANY($1::text[]) OR "supplier_user_id" = ANY($1::text[])`,
    [userIds],
  );
  await pool.query(
    `DELETE FROM "listings" WHERE "supplier_user_id" = ANY($1::text[])`,
    [userIds],
  );
  await pool.query(
    `DELETE FROM "supplier_profiles" WHERE "user_id" = ANY($1::text[])`,
    [userIds],
  );
  await pool.query(
    `DELETE FROM "requester_profiles" WHERE "user_id" = ANY($1::text[])`,
    [userIds],
  );
  await pool.query(`DELETE FROM "session" WHERE "userId" = ANY($1::text[])`, [
    userIds,
  ]);
  await pool.query(`DELETE FROM "user" WHERE "id" = ANY($1::text[])`, [
    userIds,
  ]);
  await pool.query(`DELETE FROM "districts" WHERE "id" = $1`, [
    world.districtId,
  ]);
  await pool.query(`DELETE FROM "regencies" WHERE "id" = $1`, [
    world.regencyId,
  ]);
};
