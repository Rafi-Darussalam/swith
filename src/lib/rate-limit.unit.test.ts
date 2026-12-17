import { describe, expect, it } from "vitest";

import type { SecurityLogEntry } from "@/lib/logger";

import { createRateLimiter } from "./rate-limit";
import type { RateLimitRow, RateLimitStore } from "./rate-limit";

const BASE_TIMESTAMP_MS = 1_700_000_000_000;
const MS_PER_SECOND = 1000;

const createInMemoryRateLimitStore = (now: () => number) => {
  const buckets = new Map<string, RateLimitRow>();

  return {
    upsertBucket: ({ key, windowEndsAt }) => {
      const existing = buckets.get(key);
      const currentMs = now();

      if (
        existing === undefined ||
        existing.window_ends_at.getTime() <= currentMs
      ) {
        const freshRow: RateLimitRow = {
          hit_count: 1,
          window_ends_at: windowEndsAt,
        };

        buckets.set(key, freshRow);

        return freshRow;
      }

      const updatedRow: RateLimitRow = {
        hit_count: existing.hit_count + 1,
        window_ends_at: existing.window_ends_at,
      };

      buckets.set(key, updatedRow);

      return updatedRow;
    },
  } satisfies RateLimitStore;
};

const createUnitHarness = (store: RateLimitStore, now: () => number) => {
  const loggedEvents: SecurityLogEntry[] = [];

  const limiter = createRateLimiter({
    store,
    logSecurityEvent: (entry) => {
      loggedEvents.push(entry);
    },
    now,
  });

  return { limiter, loggedEvents };
};

describe("createRateLimiter (unit)", () => {
  it("allows requests while within the configured limit", async () => {
    let currentMs = BASE_TIMESTAMP_MS;
    const store = createInMemoryRateLimitStore(() => currentMs);
    const { limiter } = createUnitHarness(store, () => currentMs);

    const first = await limiter.checkRateLimit({
      key: "sign-in:ip:alpha",
      limit: 3,
      windowSeconds: 60,
      requestId: "req-1",
      actorId: "ip:alpha",
    });

    currentMs += 1000;

    const second = await limiter.checkRateLimit({
      key: "sign-in:ip:alpha",
      limit: 3,
      windowSeconds: 60,
      requestId: "req-2",
      actorId: "ip:alpha",
    });

    const third = await limiter.checkRateLimit({
      key: "sign-in:ip:alpha",
      limit: 3,
      windowSeconds: 60,
      requestId: "req-3",
      actorId: "ip:alpha",
    });

    expect(first).toEqual({
      allowed: true,
      unavailable: false,
      retryAfterSeconds: 0,
    });

    expect(second).toEqual({
      allowed: true,
      unavailable: false,
      retryAfterSeconds: 0,
    });

    expect(third).toEqual({
      allowed: true,
      unavailable: false,
      retryAfterSeconds: 0,
    });
  });

  it("denies requests and logs a denied security event once the limit is exceeded", async () => {
    const currentMs = BASE_TIMESTAMP_MS;
    const store = createInMemoryRateLimitStore(() => currentMs);
    const { limiter, loggedEvents } = createUnitHarness(store, () => currentMs);

    await limiter.checkRateLimit({
      key: "sign-up:ip:beta",
      limit: 2,
      windowSeconds: 900,
      requestId: "req-1",
      actorId: "ip:beta",
    });

    await limiter.checkRateLimit({
      key: "sign-up:ip:beta",
      limit: 2,
      windowSeconds: 900,
      requestId: "req-2",
      actorId: "ip:beta",
    });

    const blocked = await limiter.checkRateLimit({
      key: "sign-up:ip:beta",
      limit: 2,
      windowSeconds: 900,
      requestId: "req-3",
      actorId: "ip:beta",
    });

    expect(blocked.allowed).toBe(false);
    expect(blocked.unavailable).toBe(false);
    expect(blocked.retryAfterSeconds).toBe(900);
    expect(loggedEvents).toEqual([
      {
        component: "rate-limit",
        actorId: "ip:beta",
        event: "rate_limit.exceeded",
        outcome: "denied",
        requestId: "req-3",
        details: {
          key: "sign-up:ip:beta",
          limit: 2,
          retryAfterSeconds: 900,
        },
      },
    ]);
  });

  it("resets the bucket after the window expires", async () => {
    let currentMs = BASE_TIMESTAMP_MS;
    const store = createInMemoryRateLimitStore(() => currentMs);
    const { limiter } = createUnitHarness(store, () => currentMs);

    await limiter.checkRateLimit({
      key: "sign-in:ip:gamma",
      limit: 1,
      windowSeconds: 30,
      requestId: "req-1",
      actorId: "ip:gamma",
    });

    const blocked = await limiter.checkRateLimit({
      key: "sign-in:ip:gamma",
      limit: 1,
      windowSeconds: 30,
      requestId: "req-2",
      actorId: "ip:gamma",
    });

    expect(blocked.allowed).toBe(false);

    currentMs += 30 * MS_PER_SECOND;

    const afterReset = await limiter.checkRateLimit({
      key: "sign-in:ip:gamma",
      limit: 1,
      windowSeconds: 30,
      requestId: "req-3",
      actorId: "ip:gamma",
    });

    expect(afterReset).toEqual({
      allowed: true,
      unavailable: false,
      retryAfterSeconds: 0,
    });
  });

  it("fails closed with unavailable=true and logs when database throws", async () => {
    const failingStore: RateLimitStore = {
      upsertBucket: () => {
        throw new Error("Connection refused");
      },
    };

    const { limiter, loggedEvents } = createUnitHarness(
      failingStore,
      () => BASE_TIMESTAMP_MS,
    );

    const result = await limiter.checkRateLimit({
      key: "sign-up:ip:delta",
      limit: 5,
      windowSeconds: 900,
      requestId: "req-err",
      actorId: "ip:delta",
    });

    expect(result).toEqual({
      allowed: false,
      unavailable: true,
      retryAfterSeconds: 900,
    });

    expect(loggedEvents).toHaveLength(1);
    expect(loggedEvents.at(0)?.event).toBe("rate_limit.check_failed");
    expect(loggedEvents.at(0)?.outcome).toBe("error");
  });

  it("computes retryAfterSeconds with ceiling and minimum 1 second", async () => {
    let currentMs = BASE_TIMESTAMP_MS;
    const store = createInMemoryRateLimitStore(() => currentMs);
    const { limiter } = createUnitHarness(store, () => currentMs);

    await limiter.checkRateLimit({
      key: "sign-in:ip:epsilon",
      limit: 1,
      windowSeconds: 10,
      requestId: "req-1",
      actorId: "ip:epsilon",
    });

    currentMs += 2300;

    const midWindow = await limiter.checkRateLimit({
      key: "sign-in:ip:epsilon",
      limit: 1,
      windowSeconds: 10,
      requestId: "req-2",
      actorId: "ip:epsilon",
    });

    expect(midWindow.allowed).toBe(false);
    expect(midWindow.retryAfterSeconds).toBe(8);

    const nearExpiryStore: RateLimitStore = {
      upsertBucket: () => ({
        hit_count: 2,
        window_ends_at: new Date(currentMs - 500),
      }),
    };

    const { limiter: nearExpiryLimiter } = createUnitHarness(
      nearExpiryStore,
      () => currentMs,
    );

    const minimumClamped = await nearExpiryLimiter.checkRateLimit({
      key: "sign-in:ip:epsilon",
      limit: 1,
      windowSeconds: 10,
      requestId: "req-3",
      actorId: "ip:epsilon",
    });

    expect(minimumClamped.allowed).toBe(false);
    expect(minimumClamped.retryAfterSeconds).toBe(1);
  });
});
