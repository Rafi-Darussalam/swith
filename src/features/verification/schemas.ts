import { z } from "zod";

import {
  REJECTION_REASON_MAX_LENGTH,
  REJECTION_REASON_MIN_LENGTH,
} from "@/lib/constants";

export const decideVerificationSchema = z
  .strictObject({
    submissionId: z.uuid("ID pengajuan tidak valid"),
    decision: z.enum(["approve", "reject"], {
      message: "Keputusan harus 'approve' atau 'reject'",
    }),
    reason: z.string().trim().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.decision === "reject") {
      const length = data.reason?.length ?? 0;
      if (length < REJECTION_REASON_MIN_LENGTH) {
        ctx.addIssue({
          code: "custom",
          path: ["reason"],
          message: `Alasan penolakan minimal ${REJECTION_REASON_MIN_LENGTH} karakter`,
        });
      } else if (length > REJECTION_REASON_MAX_LENGTH) {
        ctx.addIssue({
          code: "custom",
          path: ["reason"],
          message: `Alasan penolakan maksimal ${REJECTION_REASON_MAX_LENGTH} karakter`,
        });
      }
    }
  });

export type DecideVerificationInput = z.infer<typeof decideVerificationSchema>;
