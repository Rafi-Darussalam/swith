import { describe, expect, it } from "vitest";

import {
  DISPUTE_DECISION_NOTE_MAX_LENGTH,
  decideOrderDisputeSchema,
} from "./dispute";

const VALID_UUID = "0193d801-1122-7a00-8899-aabbccddeeff";

describe("decideOrderDisputeSchema", () => {
  it("accepts release_to_supplier without a note", () => {
    const parsed = decideOrderDisputeSchema.safeParse({
      disputeId: VALID_UUID,
      decision: "release_to_supplier",
    });

    expect(parsed.success).toBe(true);
  });

  it("accepts refund_to_requester with an optional note up to 500 chars", () => {
    const parsed = decideOrderDisputeSchema.safeParse({
      disputeId: VALID_UUID,
      decision: "refund_to_requester",
      decisionNote: "a".repeat(DISPUTE_DECISION_NOTE_MAX_LENGTH),
    });

    expect(parsed.success).toBe(true);
  });

  it("rejects notes longer than 500 characters", () => {
    const parsed = decideOrderDisputeSchema.safeParse({
      disputeId: VALID_UUID,
      decision: "refund_to_requester",
      decisionNote: "a".repeat(DISPUTE_DECISION_NOTE_MAX_LENGTH + 1),
    });

    expect(parsed.success).toBe(false);
  });

  it("rejects invalid UUID, unknown decision, and extra properties", () => {
    expect(
      decideOrderDisputeSchema.safeParse({
        disputeId: "not-a-uuid",
        decision: "release_to_supplier",
      }).success,
    ).toBe(false);

    expect(
      decideOrderDisputeSchema.safeParse({
        disputeId: VALID_UUID,
        decision: "cancel",
      }).success,
    ).toBe(false);

    expect(
      decideOrderDisputeSchema.safeParse({
        disputeId: VALID_UUID,
        decision: "release_to_supplier",
        extraField: true,
      }).success,
    ).toBe(false);
  });
});
