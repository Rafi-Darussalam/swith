import { describe, expect, it } from "vitest";

import {
  assertValidFreeRequestTransition,
  type FreeRequestStatus,
} from "./free-request-transition";

describe("Free Request transition state machine (SR-046)", () => {
  it.each([
    ["pending", "approved"],
    ["pending", "rejected"],
    ["pending", "cancelled"],
    ["pending", "expired"],
    ["approved", "cancelled_by_supplier"],
  ] as const)(
    "allows %s -> %s",
    (fromStatus, toStatus) => {
      expect(() =>
        assertValidFreeRequestTransition(fromStatus, toStatus),
      ).not.toThrow();
    },
  );

  it.each([
    ["pending", "pending"],
    ["approved", "approved"],
    ["approved", "rejected"],
    ["approved", "expired"],
    ["rejected", "approved"],
    ["rejected", "cancelled"],
    ["cancelled", "approved"],
    ["expired", "approved"],
    ["cancelled_by_supplier", "approved"],
  ] as const)(
    "rejects %s -> %s",
    (fromStatus, toStatus) => {
      expect(() =>
        assertValidFreeRequestTransition(
          fromStatus as FreeRequestStatus,
          toStatus as FreeRequestStatus,
        ),
      ).toThrow(/Invalid Free Request transition/u);
    },
  );
});
