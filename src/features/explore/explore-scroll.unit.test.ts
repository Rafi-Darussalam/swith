import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  buildExploreLocationKey,
  clearExploreScrollState,
  consumeExploreScrollState,
  hasActiveExploreReturnState,
  saveExploreScrollState,
} from "@/features/explore/explore-scroll";

const createMemoryStorage = (): Storage => {
  const store = new Map<string, string>();

  return {
    get length() {
      return store.size;
    },
    clear: () => {
      store.clear();
    },
    getItem: (key: string) => store.get(key) ?? null,
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    removeItem: (key: string) => {
      store.delete(key);
    },
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
  };
};

describe("explore-scroll", () => {
  beforeEach(() => {
    vi.stubGlobal("window", {
      sessionStorage: createMemoryStorage(),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("builds a stable location key from pathname and search params", () => {
    expect(buildExploreLocationKey("/", "")).toBe("/");
    expect(buildExploreLocationKey("/", "category=bahan_sisa_produksi")).toBe(
      "/?category=bahan_sisa_produksi",
    );
  });

  it("saves and consumes scroll position for a matching URL once", () => {
    saveExploreScrollState("/?type=paid", 1420.6, 1_000);

    expect(hasActiveExploreReturnState(2_000)).toBe(true);
    expect(consumeExploreScrollState("/?type=free", 2_000)).toBeNull();
    expect(consumeExploreScrollState("/?type=paid", 2_000)).toBe(1421);
    expect(consumeExploreScrollState("/?type=paid", 2_000)).toBeNull();
    expect(hasActiveExploreReturnState(2_000)).toBe(false);
  });

  it("expires stale scroll state past TTL", () => {
    saveExploreScrollState("/", 900, 1_000);

    const expiredAt = 1_000 + 31 * 60 * 1000;

    expect(hasActiveExploreReturnState(expiredAt)).toBe(false);
    expect(consumeExploreScrollState("/", expiredAt)).toBeNull();
  });

  it("clears saved scroll state explicitly", () => {
    saveExploreScrollState("/", 600, 1_000);
    clearExploreScrollState();

    expect(hasActiveExploreReturnState(1_500)).toBe(false);
  });
});
