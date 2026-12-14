import { afterAll, beforeEach, describe, expect, it } from "vitest";

import type { SecurityLogEntry } from "@/lib/logger";
import {
  createPostgresRateLimitStore,
  createRateLimiter,
} from "@/lib/rate-limit";

import {
  disconnectTestPrisma,
  getTestPrisma,
  resetRateLimitBuckets,
} from "../../../test/helpers/db";

const createRealLimiter = () => {
  const prisma = getTestPrisma();
  const loggedEvents: SecurityLogEntry[] = [];

  return createRateLimiter({
    store: createPostgresRateLimitStore(prisma),
    logSecurityEvent: (entry) => {
      loggedEvents.push(entry);
    },
  });
};

describe("PostgreSQL rate limiter (integration)", () => {
  beforeEach(async () => {
    await resetRateLimitBuckets();
  });

  afterAll(async () => {
    await resetRateLimitBuckets();
    await disconnectTestPrisma();
  });

  it("creates and increments a bucket in real PostgreSQL until limit is exceeded", async () => {
    const limiter = createRealLimiter();
    const prisma = getTestPrisma();
    const key = "integration:sign-up:bucket-1";

    const first = await limiter.checkRateLimit({
      key,
      limit: 2,
      windowSeconds: 60,
      requestId: "int-1",
      actorId: "ip:int-1",
    });

    const second = await limiter.checkRateLimit({
      key,
      limit: 2,
      windowSeconds: 60,
      requestId: "int-2",
      actorId: "ip:int-1",
    });

    const third = await limiter.checkRateLimit({
      key,
      limit: 2,
      windowSeconds: 60,
      requestId: "int-3",
      actorId: "ip:int-1",
    });

    expect(first.allowed).toBe(true);
    expect(second.allowed).toBe(true);
    expect(third.allowed).toBe(false);
    expect(third.unavailable).toBe(false);
    expect(third.retryAfterSeconds).toBeGreaterThanOrEqual(1);

    const row = await prisma.rateLimitBucket.findUnique({
      where: { bucketKey: key },
    });

    expect(row?.hitCount).toBe(3);
  });

  it("resets the bucket after window_ends_at expires", async () => {
    const limiter = createRealLimiter();
    const prisma = getTestPrisma();
    const key = "integration:sign-in:expired-bucket";

    await limiter.checkRateLimit({
      key,
      limit: 1,
      windowSeconds: 60,
      requestId: "int-exp-1",
      actorId: "ip:exp",
    });

    const blocked = await limiter.checkRateLimit({
      key,
      limit: 1,
      windowSeconds: 60,
      requestId: "int-exp-2",
      actorId: "ip:exp",
    });

    expect(blocked.allowed).toBe(false);

    await prisma.$executeRaw`
      UPDATE "rate_limit_buckets"
      SET "window_ends_at" = NOW() - INTERVAL '2 seconds'
      WHERE "bucket_key" = ${key}
    `;

    const afterExpiry = await limiter.checkRateLimit({
      key,
      limit: 1,
      windowSeconds: 60,
      requestId: "int-exp-3",
      actorId: "ip:exp",
    });

    expect(afterExpiry).toEqual({
      allowed: true,
      unavailable: false,
      retryAfterSeconds: 0,
    });

    const row = await prisma.rateLimitBucket.findUnique({
      where: { bucketKey: key },
    });

    expect(row?.hitCount).toBe(1);
  });

  it("does not lose increments under concurrent requests", async () => {
    const limiter = createRealLimiter();
    const prisma = getTestPrisma();
    const key = "integration:sign-in:concurrent";
    const totalRequests = 10;
    const limit = 5;

    const results = await Promise.all(
      Array.from(
        { length: totalRequests },
        async (_, index) =>
          await limiter.checkRateLimit({
            key,
            limit,
            windowSeconds: 60,
            requestId: `int-conc-${index}`,
            actorId: "ip:conc",
          }),
      ),
    );

    const allowedCount = results.filter((result) => result.allowed).length;

    const deniedCount = results.filter(
      (result) => !result.allowed && !result.unavailable,
    ).length;

    expect(allowedCount).toBe(limit);
    expect(deniedCount).toBe(totalRequests - limit);

    const row = await prisma.rateLimitBucket.findUnique({
      where: { bucketKey: key },
    });

    expect(row?.hitCount).toBe(totalRequests);
  });

  it("isolates buckets with different keys", async () => {
    const limiter = createRealLimiter();

    await limiter.checkRateLimit({
      key: "integration:key-a",
      limit: 1,
      windowSeconds: 60,
      requestId: "int-iso-1",
      actorId: "ip:a",
    });

    const keyABlocked = await limiter.checkRateLimit({
      key: "integration:key-a",
      limit: 1,
      windowSeconds: 60,
      requestId: "int-iso-2",
      actorId: "ip:a",
    });

    const keyBAllowed = await limiter.checkRateLimit({
      key: "integration:key-b",
      limit: 1,
      windowSeconds: 60,
      requestId: "int-iso-3",
      actorId: "ip:b",
    });

    expect(keyABlocked.allowed).toBe(false);
    expect(keyBAllowed.allowed).toBe(true);
  });
});
