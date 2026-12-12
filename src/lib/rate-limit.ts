import { hashIdentifier, logSecurityEvent } from "@/lib/logger";
import { prisma } from "@/lib/prisma";

const MS_PER_SECOND = 1000;
const MIN_RETRY_AFTER_SECONDS = 1;

interface RateLimitRow {
  hit_count: number;
  window_ends_at: Date;
}

export interface RateLimitCheckInput {
  key: string;
  limit: number;
  windowSeconds: number;
  requestId: string;
  actorId: string;
}

export interface RateLimitResult {
  allowed: boolean;
  unavailable: boolean;
  retryAfterSeconds: number;
}

const extractFirstIp = (headerValue: string | null) => {
  if (headerValue === null || headerValue.length === 0) {
    return null;
  }

  const first = headerValue.split(",")[0]?.trim() ?? "";

  return first.length > 0 ? first : null;
};

export const getClientIp = (headers: Headers) => {
  const vercelIp = extractFirstIp(headers.get("x-vercel-forwarded-for"));

  if (vercelIp !== null) {
    return vercelIp;
  }

  if (process.env.NODE_ENV !== "production") {
    const devIp =
      extractFirstIp(headers.get("x-forwarded-for")) ??
      extractFirstIp(headers.get("x-real-ip"));

    if (devIp !== null) {
      return devIp;
    }
  }

  return "unknown";
};

export const buildIpRateLimitKey = (action: string, headers: Headers) =>
  `${action}:ip:${hashIdentifier(getClientIp(headers))}`;

export const checkRateLimit = async (input: RateLimitCheckInput) => {
  const windowEndsAt = new Date(
    Date.now() + input.windowSeconds * MS_PER_SECOND
  );

  try {
    const rows = await prisma.$queryRaw<RateLimitRow[]>`
      INSERT INTO "rate_limit_buckets" ("bucket_key", "hit_count", "window_ends_at", "updated_at")
      VALUES (${input.key}, 1, ${windowEndsAt}, NOW())
      ON CONFLICT ("bucket_key") DO UPDATE SET
        "hit_count" = CASE
          WHEN "rate_limit_buckets"."window_ends_at" <= NOW() THEN 1
          ELSE "rate_limit_buckets"."hit_count" + 1
        END,
        "window_ends_at" = CASE
          WHEN "rate_limit_buckets"."window_ends_at" <= NOW() THEN EXCLUDED."window_ends_at"
          ELSE "rate_limit_buckets"."window_ends_at"
        END,
        "updated_at" = NOW()
      RETURNING "hit_count", "window_ends_at"
    `;

    const row = rows.at(0);

    if (row === undefined) {
      throw new Error("Rate limit upsert returned no row");
    }

    if (row.hit_count > input.limit) {
      const remainingMs = new Date(row.window_ends_at).getTime() - Date.now();

      const retryAfterSeconds = Math.max(
        MIN_RETRY_AFTER_SECONDS,
        Math.ceil(remainingMs / MS_PER_SECOND)
      );

      return {
        allowed: false,
        unavailable: false,
        retryAfterSeconds,
      } satisfies RateLimitResult;
    }

    return {
      allowed: true,
      unavailable: false,
      retryAfterSeconds: 0,
    } satisfies RateLimitResult;
  } catch (error) {
    logSecurityEvent({
      component: "rate-limit",
      actorId: input.actorId,
      event: "rate_limit.check_failed",
      outcome: "error",
      requestId: input.requestId,
      details: {
        key: input.key,
        errorName: error instanceof Error ? error.name : "UnknownError",
      },
    });

    return {
      allowed: false,
      unavailable: true,
      retryAfterSeconds: input.windowSeconds,
    } satisfies RateLimitResult;
  }
};
