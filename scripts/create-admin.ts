import "dotenv/config";

import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { Pool } from "pg";

const PASSWORD_MIN_LENGTH = 8;
const PASSWORD_MAX_LENGTH = 128;

// SR-014 / ADR-007: controlled CLI provisioning for admin accounts; never seeded with default credentials.
const createAdmin = async (): Promise<void> => {
  const connectionString = process.env.DIRECT_URL ?? process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("Set DIRECT_URL or DATABASE_URL environment variable.");
  }

  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  const name = process.env.ADMIN_NAME?.trim() || "Admin Swith";

  if (!email || !password) {
    throw new Error("Set ADMIN_EMAIL and ADMIN_PASSWORD environment variables.");
  }

  if (
    password.length < PASSWORD_MIN_LENGTH ||
    password.length > PASSWORD_MAX_LENGTH
  ) {
    throw new Error(
      `ADMIN_PASSWORD must be between ${PASSWORD_MIN_LENGTH} and ${PASSWORD_MAX_LENGTH} characters.`
    );
  }

  const pool = new Pool({ connectionString });
  const client = await pool.connect();

  try {
    const existing = await client.query<{ id: string }>(
      `SELECT "id" FROM "user" WHERE "email" = $1`,
      [email]
    );
    if (existing.rows.length > 0) {
      throw new Error("An account with this email already exists.");
    }

    const userId = randomUUID();
    const accountId = randomUUID();
    const passwordHash = await hashPassword(password);

    await client.query("BEGIN");
    await client.query(
      `INSERT INTO "user" ("id", "name", "email", "emailVerified", "role", "createdAt", "updatedAt")
       VALUES ($1, $2, $3, true, 'admin', NOW(), NOW())`,
      [userId, name, email]
    );
    await client.query(
      `INSERT INTO "account" ("id", "accountId", "providerId", "userId", "password", "createdAt", "updatedAt")
       VALUES ($1, $2, 'credential', $3, $4, NOW(), NOW())`,
      [accountId, userId, userId, passwordHash]
    );
    await client.query("COMMIT");

    process.stdout.write(`Admin account created for ${email} (id: ${userId}).\n`);
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
};

createAdmin().catch((error: unknown) => {
  process.stderr.write(
    `Admin provisioning failed: ${error instanceof Error ? error.message : String(error)}\n`
  );
  process.exitCode = 1;
});
