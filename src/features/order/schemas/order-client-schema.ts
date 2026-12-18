import { z } from "zod";

export const meResponseSchema = z.object({
  data: z.object({
    id: z.string(),
    email: z.string(),
    name: z.string(),
    role: z.enum(["pemasok", "peminta", "admin"]),
    verificationStatus: z
      .enum(["unsubmitted", "pending", "verified", "rejected"])
      .nullable(),
    isProfileComplete: z.boolean().nullable(),
    defaultRedirectPath: z.string(),
    redirectPath: z.string(),
  }),
});

export type CurrentUserMeData = z.infer<typeof meResponseSchema>["data"];

const settlementSummarySchema = z.object({
  settlementType: z.enum(["payout", "refund"]),
  triggerSource: z.enum([
    "manual_confirm",
    "auto_confirm",
    "admin_dispute_release",
    "admin_dispute_refund",
    "late_payment_refund",
  ]),
  status: z.enum([
    "pending",
    "processing",
    "pending_compliance",
    "failed",
    "rejected",
    "reversed",
    "manual_review",
    "succeeded",
  ]),
  retryCount: z.number(),
  settledAt: z.string().nullable(),
});

const disputeSummarySchema = z.object({
  id: z.string(),
  reason: z.string(),
  decision: z.enum(["release_to_supplier", "refund_to_requester"]).nullable(),
  decisionNote: z.string().nullable(),
  decidedAt: z.string().nullable(),
  createdAt: z.string(),
});

export const orderDetailResponseSchema = z.object({
  data: z.object({
    id: z.string(),
    orderCode: z.string(),
    listingId: z.string(),
    status: z.enum([
      "pending_payment",
      "paid",
      "completed",
      "cancelled",
      "disputed",
      "refunded",
    ]),
    quantity: z.number(),
    unitPriceSnapshot: z.number(),
    totalAmount: z.number(),
    listingTitleSnapshot: z.string(),
    listingUnitSnapshot: z.string(),
    requesterNameSnapshot: z.string(),
    requesterTypeSnapshot: z.string(),
    requesterRegencyNameSnapshot: z.string(),
    requesterDistrictNameSnapshot: z.string(),
    supplierBusinessName: z.string().nullable(),
    paymentExpiresAt: z.string(),
    paidAt: z.string().nullable(),
    autoConfirmAt: z.string().nullable(),
    completedAt: z.string().nullable(),
    cancelledAt: z.string().nullable(),
    cancelReason: z.string().nullable(),
    createdAt: z.string(),
    counterpartyWhatsappUrl: z.string().nullable(),
    settlement: settlementSummarySchema.nullable(),
    dispute: disputeSummarySchema.nullable(),
  }),
});
