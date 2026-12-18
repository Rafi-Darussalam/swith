import { z } from "zod";

export const DISPUTE_DECISIONS = [
  "release_to_supplier",
  "refund_to_requester",
] as const;

export type DisputeDecisionType = (typeof DISPUTE_DECISIONS)[number];

export const DISPUTE_DECISION_NOTE_MAX_LENGTH = 500;

export const decideOrderDisputeSchema = z.strictObject({
  disputeId: z.uuid("ID sengketa tidak valid"),
  decision: z.enum(DISPUTE_DECISIONS, {
    message: "Keputusan sengketa tidak valid",
  }),
  decisionNote: z
    .string()
    .trim()
    .max(
      DISPUTE_DECISION_NOTE_MAX_LENGTH,
      "Catatan keputusan maksimal 500 karakter",
    )
    .optional(),
});

export type DecideOrderDisputeInput = z.infer<typeof decideOrderDisputeSchema>;

export const retryDisputeSettlementSchema = z.strictObject({
  disputeId: z.uuid("ID sengketa tidak valid"),
});

export type RetryDisputeSettlementInput = z.infer<
  typeof retryDisputeSettlementSchema
>;
