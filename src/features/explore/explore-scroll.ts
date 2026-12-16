const EXPLORE_SCROLL_STORAGE_KEY = "swith:explore:scroll-state";
const SCROLL_STATE_TTL_MS = 30 * 60 * 1000;

export interface ExploreScrollState {
  url: string;
  scrollY: number;
  savedAt: number;
}

const isBrowserStorageAvailable = () =>
  typeof window !== "undefined" && typeof window.sessionStorage !== "undefined";

export const buildExploreLocationKey = (
  pathname: string,
  searchParamsString: string,
) =>
  searchParamsString === "" ? pathname : `${pathname}?${searchParamsString}`;

export const saveExploreScrollState = (
  url: string,
  scrollY: number,
  now: number = Date.now(),
) => {
  if (!isBrowserStorageAvailable()) {
    return;
  }

  const payload: ExploreScrollState = {
    url,
    scrollY: Math.max(0, Math.round(scrollY)),
    savedAt: now,
  };

  try {
    window.sessionStorage.setItem(
      EXPLORE_SCROLL_STORAGE_KEY,
      JSON.stringify(payload),
    );
  } catch {
    // Ignore storage quota or private-mode errors.
  }
};

export const readExploreScrollState = (
  now: number = Date.now(),
): ExploreScrollState | null => {
  if (!isBrowserStorageAvailable()) {
    return null;
  }

  try {
    const raw = window.sessionStorage.getItem(EXPLORE_SCROLL_STORAGE_KEY);

    if (raw === null) {
      return null;
    }

    const parsed: unknown = JSON.parse(raw);

    if (
      typeof parsed !== "object" ||
      parsed === null ||
      !("url" in parsed) ||
      !("scrollY" in parsed) ||
      !("savedAt" in parsed)
    ) {
      return null;
    }

    const candidate = parsed as Record<string, unknown>;

    if (
      typeof candidate.url !== "string" ||
      typeof candidate.scrollY !== "number" ||
      typeof candidate.savedAt !== "number"
    ) {
      return null;
    }

    if (now - candidate.savedAt > SCROLL_STATE_TTL_MS) {
      window.sessionStorage.removeItem(EXPLORE_SCROLL_STORAGE_KEY);

      return null;
    }

    return {
      url: candidate.url,
      scrollY: candidate.scrollY,
      savedAt: candidate.savedAt,
    };
  } catch {
    return null;
  }
};

export const consumeExploreScrollState = (
  expectedUrl: string,
  now: number = Date.now(),
): number | null => {
  const state = readExploreScrollState(now);

  if (state === null || state.url !== expectedUrl) {
    return null;
  }

  clearExploreScrollState();

  return state.scrollY;
};

export const clearExploreScrollState = () => {
  if (!isBrowserStorageAvailable()) {
    return;
  }

  try {
    window.sessionStorage.removeItem(EXPLORE_SCROLL_STORAGE_KEY);
  } catch {
    // Ignore storage errors.
  }
};

export const hasActiveExploreReturnState = (now: number = Date.now()) =>
  readExploreScrollState(now) !== null;
