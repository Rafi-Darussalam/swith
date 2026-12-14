"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";

const MODS = ["ctrl", "alt", "shift", "meta"] as const;
const MOD_SET: ReadonlySet<string> = new Set(MODS);

const MOD_ORDER: ReadonlyMap<string, number> = new Map(
  MODS.map((mod, index) => [mod, index]),
);

const IGNORE_FOCUS = new Set(["INPUT", "TEXTAREA", "SELECT"]);

export interface UseKeypressOptions {
  /** One or more chords, e.g. `"meta+k"` or `["ctrl+b", "meta+b"]` — any match fires `callback`. */
  combo: string | string[];
  callback: (event: KeyboardEvent) => void;
  /** When true, calls `preventDefault()` if a chord matches. Default is true. */
  preventDefault?: boolean;
  /** Element to attach to; omit for `window`. */
  target?: HTMLElement | null;
  /** When false, the listener is not attached. Default is true. */
  enabled?: boolean;
  /** When true, the shortcut also fires while an input is focused. Default is false. */
  enableOnInputs?: boolean;
  /** Listen during capture so the shortcut runs before dialog dismiss handlers. Default is false. */
  capture?: boolean;
}

const normalize = (combo: string) => {
  const parts = combo
    .toLowerCase()
    .split("+")
    .map((part) => part.trim());

  const mods = parts
    .filter((part) => MOD_SET.has(part))
    .toSorted((a, b) => (MOD_ORDER.get(a) ?? 0) - (MOD_ORDER.get(b) ?? 0));

  const keys = parts.filter((part) => !MOD_SET.has(part));

  return [...mods, ...keys].join("+");
};

const matches = (event: KeyboardEvent, normalizedCombo: string) => {
  const segments = normalizedCombo.split("+");
  const wantedMods = new Set(segments.filter((part) => MOD_SET.has(part)));
  const wantedKey = segments.find((part) => !MOD_SET.has(part));

  const actualMods = new Set<string>();

  if (event.ctrlKey) {
    actualMods.add("ctrl");
  }

  if (event.altKey) {
    actualMods.add("alt");
  }

  if (event.shiftKey) {
    actualMods.add("shift");
  }

  if (event.metaKey) {
    actualMods.add("meta");
  }

  if (
    wantedMods.size !== actualMods.size ||
    ![...wantedMods].every((modifier) => actualMods.has(modifier))
  ) {
    return false;
  }

  return event.key.toLowerCase() === wantedKey;
};

/**
 * Listens for `keydown` shortcut chords. Skips firing while focus is in an input,
 * textarea, select, or `contentEditable` region unless `enableOnInputs` is set.
 */
export const useKeypress = ({
  combo,
  callback,
  preventDefault = true,
  target,
  enabled = true,
  enableOnInputs = false,
  capture = false,
}: UseKeypressOptions) => {
  const callbackRef = useRef(callback);
  useEffect(() => {
    callbackRef.current = callback;
  }, [callback]);

  const normalized = useMemo(
    () => (Array.isArray(combo) ? combo : [combo]).map(normalize),
    [combo],
  );

  const onKeyDown = useCallback(
    (event: KeyboardEvent) => {
      const element =
        event.target instanceof HTMLElement ? event.target : undefined;

      const focusIsInput =
        (element !== undefined && IGNORE_FOCUS.has(element.tagName)) ||
        Boolean(element?.isContentEditable);

      if (focusIsInput && !enableOnInputs) {
        return;
      }

      for (const chord of normalized) {
        if (!matches(event, chord)) {
          continue;
        }

        if (preventDefault) {
          event.preventDefault();
        }

        callbackRef.current(event);
        break;
      }
    },
    [enableOnInputs, normalized, preventDefault],
  );

  useEffect(() => {
    if (!enabled) {
      return;
    }

    if (target) {
      target.addEventListener("keydown", onKeyDown, capture);

      return () => {
        target.removeEventListener("keydown", onKeyDown, capture);
      };
    }

    window.addEventListener("keydown", onKeyDown, capture);

    return () => {
      window.removeEventListener("keydown", onKeyDown, capture);
    };
  }, [capture, enabled, onKeyDown, target]);
};
