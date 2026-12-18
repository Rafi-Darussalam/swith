import "dotenv/config";

import { randomUUID } from "node:crypto";
import { createInterface } from "node:readline/promises";

import { hashPassword } from "better-auth/crypto";
import { Pool } from "pg";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;
const MIN_PASSWORD_LENGTH = 12;
const MAX_PASSWORD_LENGTH = 128;
const MIN_NAME_LENGTH = 2;
const MAX_NAME_LENGTH = 100;

interface ParsedCliArgs {
  email?: string;
  name?: string;
}

const parseCliArgs = (argv: readonly string[]): ParsedCliArgs => {
  const result: ParsedCliArgs = {};

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    const nextValue = argv[index + 1];

    if (arg === "--email" && nextValue !== undefined) {
      result.email = nextValue;
      index += 1;
    } else if (arg === "--name" && nextValue !== undefined) {
      result.name = nextValue;
      index += 1;
    }
  }

  return result;
};

const normalizeEmail = (raw: string) => raw.trim().toLowerCase();

const promptHidden = async (label: string): Promise<string> => {
  const { stdin, stdout } = process;

  if (!stdin.isTTY) {
    throw new Error(
      "Password harus diberikan melalui variabel lingkungan ADMIN_PASSWORD pada mode non-interaktif.",
    );
  }

  stdout.write(label);

  return await new Promise<string>((resolve, reject) => {
    let buffer = "";

    const cleanup = () => {
      stdin.setRawMode(false);
      stdin.pause();
      stdin.removeListener("data", onData);
    };

    const onData = (chunk: Buffer) => {
      const text = chunk.toString("utf8");

      for (const char of text) {
        if (char === "\u0003") {
          cleanup();
          stdout.write("\n");
          reject(new Error("Dibatalkan oleh pengguna."));

          return;
        }

        if (char === "\r" || char === "\n") {
          cleanup();
          stdout.write("\n");
          resolve(buffer);

          return;
        }

        if (char === "\u007F" || char === "\b") {
          buffer = buffer.slice(0, -1);
        } else {
          buffer += char;
        }
      }
    };

    stdin.setRawMode(true);
    stdin.resume();
    stdin.on("data", onData);
  });
};

const readCredentials = async () => {
  const cliArgs = parseCliArgs(process.argv.slice(2));
  const envEmail = process.env.ADMIN_EMAIL;
  const envName = process.env.ADMIN_NAME;
  const envPassword = process.env.ADMIN_PASSWORD;

  let rawEmail = cliArgs.email ?? envEmail ?? "";
  let rawName = cliArgs.name ?? envName ?? "";
  let password = envPassword ?? "";

  if (rawEmail.trim().length === 0 || rawName.trim().length === 0) {
    const rl = createInterface({
      input: process.stdin,
      output: process.stdout,
    });

    try {
      if (rawEmail.trim().length === 0) {
        rawEmail = await rl.question("Email Admin: ");
      }

      if (rawName.trim().length === 0) {
        rawName = await rl.question("Nama Admin: ");
      }
    } finally {
      rl.close();
    }
  }

  if (password.length === 0) {
    password = await promptHidden("Kata sandi Admin (minimal 12 karakter): ");
    const confirmation = await promptHidden("Konfirmasi kata sandi Admin: ");

    if (password !== confirmation) {
      throw new Error("Konfirmasi kata sandi tidak cocok.");
    }
  }

  const email = normalizeEmail(rawEmail);
  const name = rawName.trim();

  if (!EMAIL_PATTERN.test(email)) {
    throw new Error("Format email Admin tidak valid.");
  }

  if (name.length < MIN_NAME_LENGTH || name.length > MAX_NAME_LENGTH) {
    throw new Error(
      `Nama Admin harus antara ${MIN_NAME_LENGTH} hingga ${MAX_NAME_LENGTH} karakter.`,
    );
  }

  if (
    password.length < MIN_PASSWORD_LENGTH ||
    password.length > MAX_PASSWORD_LENGTH
  ) {
    throw new Error(
      `Kata sandi Admin harus antara ${MIN_PASSWORD_LENGTH} hingga ${MAX_PASSWORD_LENGTH} karakter.`,
    );
  }

  return { email, name, password };
};

const main = async () => {
  const connectionString = process.env.DIRECT_URL ?? process.env.DATABASE_URL;

  if (connectionString === undefined || connectionString.trim().length === 0) {
    throw new Error("DATABASE_URL atau DIRECT_URL wajib dikonfigurasi.");
  }

  const { email, name, password } = await readCredentials();

  const pool = new Pool({ connectionString });
  const client = await pool.connect();

  try {
    const existing = await client.query<{ id: string }>(
      'SELECT "id" FROM "user" WHERE "email" = $1 LIMIT 1',
      [email],
    );

    if (existing.rows.length > 0) {
      throw new Error(
        `Akun dengan email ${email} sudah terdaftar. Provisioning dibatalkan.`,
      );
    }

    const passwordHash = await hashPassword(password);
    const userId = randomUUID();
    const accountId = randomUUID();
    const now = new Date();

    await client.query("BEGIN");

    try {
      await client.query(
        `INSERT INTO "user" ("id", "name", "email", "emailVerified", "role", "createdAt", "updatedAt")
         VALUES ($1, $2, $3, $4, 'admin', $5, $5)`,
        [userId, name, email, true, now],
      );

      await client.query(
        `INSERT INTO "account" ("id", "accountId", "providerId", "userId", "password", "createdAt", "updatedAt")
         VALUES ($1, $2, 'credential', $3, $4, $5, $5)`,
        [accountId, userId, userId, passwordHash, now],
      );

      await client.query("COMMIT");
    } catch (txError) {
      await client.query("ROLLBACK");
      throw txError;
    }

    process.stdout.write(
      `Admin berhasil dibuat (userId=${userId}, email=${email}).\n`,
    );
  } finally {
    client.release();
    await pool.end();
  }
};

main().catch((error: unknown) => {
  const message =
    error instanceof Error ? error.message : "Gagal membuat akun Admin.";

  process.stderr.write(`Error: ${message}\n`);
  process.exitCode = 1;
});
