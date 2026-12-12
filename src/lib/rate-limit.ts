import { createHash } from "node:crypto";

import { DomainError } from "@/lib/errors";
import { logError, logWarn } from "@/lib/logger";
import { prisma } from "@/lib/prisma";

interface RateLimitRow {
  hit_count: number;
  window_ends_at: Date;
}

export interface RateLimitConfig {
  bucketKey: string;
  limit: number;
  windowSeconds: number;
}

export const hashIdentifier = (raw: string): string =>
  createHash("sha256").update(raw).digest("hex").slice(0, 32);

export const extractClientIpHash = (headers: Headers): string => {
  // ADR-008: trust Vercel edge header first; fall back to x-forwarded-for only in non-production.
  const vercelIp = headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim();
  if (vercelIp) {
    return hashIdentifier(vercelIp);
  }

  if (process.env.NODE_ENV !== "production") {
    const devForwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
    if (devForwarded) {
      return hashIdentifier(devForwarded);
    }
    return hashIdentifier("127.0.0.1");
  }

  return hashIdentifier("unknown-edge-ip");
};

export const assertNotRateLimited = async (
  bucketKey: string,
  limit: number
): Promise<void> => {
  let bucket: { hitCount: number; windowEndsAt: Date } | null;

  try {
    bucket = await prisma.rateLimitBucket.findUnique({
      where: { bucketKey },
      select: { hitCount: true, windowEndsAt: true },
    });
  } catch (error) {
    // ADR-008: fail-closed when rate-limit storage fails.
    logError("rate_limit.storage_error", {
      bucketKey,
      errMessage: error instanceof Error ? error.message : String(error),
    });
    throw new DomainError({
      code: "RATE_LIMITED",
      httpStatus: 429,
      safeMessage: "Layanan sedang sibuk. Silakan coba beberapa saat lagi.",
      retryAfterSeconds: 60,
    });
  }

  if (
    bucket &&
    bucket.windowEndsAt.getTime() > Date.now() &&
    bucket.hitCount >= limit
  ) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((bucket.windowEndsAt.getTime() - Date.now()) / 1000)
    );
    logWarn("rate_limit.blocked", {
      bucketKey,
      hitCount: bucket.hitCount,
      limit,
    });
    throw new DomainError({
      code: "RATE_LIMITED",
      httpStatus: 429,
      safeMessage: "Terlalu banyak percobaan. Silakan coba lagi nanti.",
      retryAfterSeconds,
    });
  }
};

export const assertRateLimit = async (
  config: RateLimitConfig
): Promise<void> => {
  let rows: RateLimitRow[];

  try {
    rows = await prisma.$queryRaw<RateLimitRow[]>`
      INSERT INTO "rate_limit_buckets" ("bucket_key", "hit_count", "window_ends_at", "updated_at")
      VALUES (
        ${config.bucketKey},
        1,
        NOW() + make_interval(secs => ${config.windowSeconds}::double precision),
        NOW()
      )
      ON CONFLICT ("bucket_key") DO UPDATE
      SET
        "hit_count" = CASE
          WHEN "rate_limit_buckets"."window_ends_at" <= NOW() THEN 1
          ELSE "rate_limit_buckets"."hit_count" + 1
        END,
        "window_ends_at" = CASE
          WHEN "rate_limit_buckets"."window_ends_at" <= NOW()
            THEN NOW() + make_interval(secs => ${config.windowSeconds}::double precision)
          ELSE "rate_limit_buckets"."window_ends_at"
        END,
        "updated_at" = NOW()
      RETURNING "hit_count", "window_ends_at"
    `;
  } catch (error) {
    // ADR-008: fail-closed when rate-limit storage fails.
    logError("rate_limit.storage_error", {
      bucketKey: config.bucketKey,
      errMessage: error instanceof Error ? error.message : String(error),
    });
    throw new DomainError({
      code: "RATE_LIMITED",
      httpStatus: 429,
      safeMessage: "Layanan sedang sibuk. Silakan coba beberapa saat lagi.",
      retryAfterSeconds: 60,
    });
  }

  const row = rows[0];
  if (!row) {
    throw new DomainError({
      code: "RATE_LIMITED",
      httpStatus: 429,
      safeMessage: "Terlalu banyak permintaan. Silakan coba lagi nanti.",
      retryAfterSeconds: config.windowSeconds,
    });
  }

  if (row.hit_count > config.limit) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((new Date(row.window_ends_at).getTime() - Date.now()) / 1000)
    );
    logWarn("rate_limit.exceeded", {
      bucketKey: config.bucketKey,
      hitCount: row.hit_count,
      limit: config.limit,
    });
    throw new DomainError({
      code: "RATE_LIMITED",
      httpStatus: 429,
      safeMessage: "Terlalu banyak permintaan. Silakan coba lagi nanti.",
      retryAfterSeconds,
    });
  }
};
