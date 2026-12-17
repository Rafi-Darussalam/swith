import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";

import { Client } from "pg";
import { afterEach, describe, expect, it } from "vitest";

const MIGRATION_DIR = path.resolve(process.cwd(), "prisma/migrations");
const BASE_MIGRATIONS = [
  "20261211093445_better_auth_init/migration.sql",
  "20261211134556_add_domain_schema_models/migration.sql",
] as const;
const US501_MIGRATION =
  "20261215103000_add_us501_free_request_constraints/migration.sql";

const loadSql = async (relativePath: string) =>
  await readFile(path.join(MIGRATION_DIR, relativePath), "utf8");

const getTestConnectionString = () => {
  const connectionString = process.env.TEST_DATABASE_URL;

  if (connectionString === undefined || connectionString.length === 0) {
    throw new Error("TEST_DATABASE_URL environment variable is not set");
  }

  return connectionString;
};

const createIsolatedSchemaContext = async () => {
  const schemaName = `us501_mig_${randomUUID().replace(/-/gu, "").slice(0, 16)}`;
  const client = new Client({ connectionString: getTestConnectionString() });

  await client.connect();
  await client.query(`CREATE SCHEMA "${schemaName}"`);
  await client.query(`SET search_path TO "${schemaName}"`);

  for (const migration of BASE_MIGRATIONS) {
    const sql = await loadSql(migration);
    await client.query(sql);
  }

  return { client, schemaName };
};

const seedListingAndUsers = async (
  client: Client,
  options: { stockQuantity?: number } = {},
) => {
  const regencyId = `r-${randomUUID().slice(0, 8)}`;
  const districtId = `d-${randomUUID().slice(0, 8)}`;
  const supplierId = `sup-${randomUUID().slice(0, 10)}`;
  const requesterAId = `reqA-${randomUUID().slice(0, 10)}`;
  const requesterBId = `reqB-${randomUUID().slice(0, 10)}`;
  const listingId = randomUUID();

  await client.query(`INSERT INTO "regencies" ("id", "name") VALUES ($1, $2)`, [
    regencyId,
    "Test Regency",
  ]);
  await client.query(
    `INSERT INTO "districts" ("id", "regency_id", "name") VALUES ($1, $2, $3)`,
    [districtId, regencyId, "Test District"],
  );
  await client.query(
    `INSERT INTO "user" ("id", "name", "email", "role", "updatedAt")
     VALUES ($1, 'Supplier', $2, 'pemasok', NOW()),
            ($3, 'Requester A', $4, 'peminta', NOW()),
            ($5, 'Requester B', $6, 'peminta', NOW())`,
    [
      supplierId,
      `${supplierId}@example.test`,
      requesterAId,
      `${requesterAId}@example.test`,
      requesterBId,
      `${requesterBId}@example.test`,
    ],
  );
  await client.query(
    `INSERT INTO "listings" (
      "id", "supplier_user_id", "category", "listing_type", "title",
      "description", "stock_quantity", "unit", "regency_id", "district_id",
      "status", "updated_at"
    ) VALUES (
      $1, $2, 'barang_berlebih', 'free', 'Barang Migration Test',
      'Deskripsi barang', $3, 'pcs', $4, $5, 'active', NOW()
    )`,
    [listingId, supplierId, options.stockQuantity ?? 5, regencyId, districtId],
  );

  return { supplierId, requesterAId, requesterBId, listingId };
};

describe("US501 migration (integration, PostgreSQL 16)", () => {
  const contexts: { client: Client; schemaName: string }[] = [];

  afterEach(async () => {
    while (contexts.length > 0) {
      const ctx = contexts.pop();

      if (ctx === undefined) {
        continue;
      }

      try {
        await ctx.client.query("ROLLBACK").catch(() => undefined);
        await ctx.client.query(
          `DROP SCHEMA IF EXISTS "${ctx.schemaName}" CASCADE`,
        );
      } finally {
        await ctx.client.end();
      }
    }
  });

  it("succeeds on an empty database and validates stock constraint and indexes", async () => {
    const ctx = await createIsolatedSchemaContext();
    contexts.push(ctx);

    const migrationSql = await loadSql(US501_MIGRATION);
    await ctx.client.query(migrationSql);

    const constraintResult = await ctx.client.query<{
      conname: string;
      convalidated: boolean;
    }>(
      `SELECT c.conname, c.convalidated
       FROM pg_constraint c
       JOIN pg_namespace n ON n.oid = c.connamespace
       WHERE n.nspname = $1
         AND c.conname = 'listings_stock_quantity_non_negative_check'`,
      [ctx.schemaName],
    );

    expect(constraintResult.rows).toEqual([
      {
        conname: "listings_stock_quantity_non_negative_check",
        convalidated: true,
      },
    ]);

    const indexResult = await ctx.client.query<{ indexname: string }>(
      `SELECT indexname
       FROM pg_indexes
       WHERE schemaname = $1
         AND indexname IN (
           'uq_free_req_one_pending_per_requester_listing',
           'uq_notif_unread_free_req_per_listing'
         )
       ORDER BY indexname`,
      [ctx.schemaName],
    );

    expect(indexResult.rows.map((row) => row.indexname)).toEqual([
      "uq_free_req_one_pending_per_requester_listing",
      "uq_notif_unread_free_req_per_listing",
    ]);
  });

  it("expires aged pending requests with decided_at and append-only history before indexing", async () => {
    const ctx = await createIsolatedSchemaContext();
    contexts.push(ctx);

    const { supplierId, requesterAId, listingId } = await seedListingAndUsers(
      ctx.client,
    );
    const expiredId = randomUUID();
    const activeId = randomUUID();

    await ctx.client.query(
      `INSERT INTO "free_requests" (
        "id", "listing_id", "supplier_user_id", "requester_user_id", "quantity",
        "listing_title_snapshot", "listing_unit_snapshot", "requester_name_snapshot",
        "requester_type_snapshot", "requester_regency_name_snapshot",
        "requester_district_name_snapshot", "requester_whatsapp_snapshot",
        "status", "expires_at", "created_at", "updated_at"
      ) VALUES
      (
        $1, $3, $4, $5, 1, 'Barang', 'pcs', 'Requester', 'umkm',
        'Regency', 'District', '6281234567890', 'pending',
        NOW() - INTERVAL '1 day', NOW() - INTERVAL '15 days', NOW() - INTERVAL '15 days'
      ),
      (
        $2, $3, $4, $5, 1, 'Barang', 'pcs', 'Requester', 'umkm',
        'Regency', 'District', '6281234567890', 'pending',
        NOW() + INTERVAL '13 days', NOW() - INTERVAL '1 day', NOW() - INTERVAL '1 day'
      )`,
      [expiredId, activeId, listingId, supplierId, requesterAId],
    );

    const migrationSql = await loadSql(US501_MIGRATION);
    await ctx.client.query(migrationSql);

    const rows = await ctx.client.query<{
      id: string;
      status: string;
      decided_at: Date | null;
    }>(
      `SELECT "id", "status", "decided_at"
       FROM "free_requests"
       WHERE "id" IN ($1, $2)`,
      [expiredId, activeId],
    );

    const expiredRow = rows.rows.find((row) => row.id === expiredId);
    const activeRow = rows.rows.find((row) => row.id === activeId);

    expect(expiredRow?.status).toBe("expired");
    expect(expiredRow?.decided_at).not.toBeNull();
    expect(activeRow?.status).toBe("pending");
    expect(activeRow?.decided_at).toBeNull();

    const history = await ctx.client.query<{
      actor_type: string;
      from_status: string;
      to_status: string;
      system_reason: string;
    }>(
      `SELECT "actor_type", "from_status", "to_status", "system_reason"
       FROM "free_request_status_history"
       WHERE "free_request_id" = $1`,
      [expiredId],
    );

    expect(history.rows).toEqual([
      {
        actor_type: "system",
        from_status: "pending",
        to_status: "expired",
        system_reason: "request_expired",
      },
    ]);
  });

  it("blocks migration and rolls back when non-expired duplicate pending pairs exist", async () => {
    const ctx = await createIsolatedSchemaContext();
    contexts.push(ctx);

    const { supplierId, requesterAId, listingId } = await seedListingAndUsers(
      ctx.client,
    );

    for (const id of [randomUUID(), randomUUID()]) {
      await ctx.client.query(
        `INSERT INTO "free_requests" (
          "id", "listing_id", "supplier_user_id", "requester_user_id", "quantity",
          "listing_title_snapshot", "listing_unit_snapshot", "requester_name_snapshot",
          "requester_type_snapshot", "requester_regency_name_snapshot",
          "requester_district_name_snapshot", "requester_whatsapp_snapshot",
          "status", "expires_at", "created_at", "updated_at"
        ) VALUES (
          $1, $2, $3, $4, 1, 'Barang', 'pcs', 'Requester', 'umkm',
          'Regency', 'District', '6281234567890', 'pending',
          NOW() + INTERVAL '13 days', NOW() - INTERVAL '1 day', NOW() - INTERVAL '1 day'
        )`,
        [id, listingId, supplierId, requesterAId],
      );
    }

    const migrationSql = await loadSql(US501_MIGRATION);

    await expect(ctx.client.query(migrationSql)).rejects.toMatchObject({
      code: "23505",
    });

    await ctx.client.query("ROLLBACK");

    const remaining = await ctx.client.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM "free_requests" WHERE "status" = 'pending'`,
    );

    expect(remaining.rows[0]?.count).toBe("2");
  });

  it("blocks migration and preserves legacy negative stock rows without silent zeroing", async () => {
    const ctx = await createIsolatedSchemaContext();
    contexts.push(ctx);

    const { listingId } = await seedListingAndUsers(ctx.client, {
      stockQuantity: -3,
    });

    const migrationSql = await loadSql(US501_MIGRATION);

    await expect(ctx.client.query(migrationSql)).rejects.toMatchObject({
      code: "23514",
    });

    await ctx.client.query("ROLLBACK");

    const listing = await ctx.client.query<{ stock_quantity: number }>(
      `SELECT "stock_quantity" FROM "listings" WHERE "id" = $1`,
      [listingId],
    );

    expect(listing.rows[0]?.stock_quantity).toBe(-3);
  });

  it("locks listings before free_requests to match runtime transaction lock ordering", async () => {
    const migrationSql = await loadSql(US501_MIGRATION);
    const listingsLockIndex = migrationSql.indexOf(
      'LOCK TABLE "listings" IN SHARE ROW EXCLUSIVE MODE',
    );
    const freeRequestsLockIndex = migrationSql.indexOf(
      'LOCK TABLE "free_requests" IN SHARE ROW EXCLUSIVE MODE',
    );

    expect(listingsLockIndex).toBeGreaterThan(-1);
    expect(freeRequestsLockIndex).toBeGreaterThan(listingsLockIndex);
  });
});
