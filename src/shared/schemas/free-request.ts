import { z } from "zod";

const QUANTITY_PATTERN = /^[0-9]+$/u;
const MIN_QUANTITY = 1;
const MAX_QUANTITY = 1_000_000;
const MIN_NOTE_LENGTH = 2;
const MAX_NOTE_LENGTH = 300;

const quantitySchema = z
  .string({
    error: "Jumlah harus dikirim sebagai teks digit ASCII",
  })
  .regex(
    QUANTITY_PATTERN,
    "Jumlah harus berupa digit ASCII tanpa tanda, spasi, atau pecahan",
  )
  .transform((value) => Number(value))
  .refine(Number.isSafeInteger, "Jumlah harus berupa bilangan bulat yang aman")
  .pipe(
    z
      .number()
      .int("Jumlah harus berupa bilangan bulat")
      .min(MIN_QUANTITY, "Jumlah minimal 1")
      .max(MAX_QUANTITY, "Jumlah maksimal 1.000.000"),
  );

const noteSchema = z
  .string()
  .trim()
  .max(MAX_NOTE_LENGTH, "Catatan maksimal 300 karakter")
  .refine(
    (value) => value.length === 0 || value.length >= MIN_NOTE_LENGTH,
    "Catatan harus kosong atau berisi minimal 2 karakter",
  )
  .optional();

export const createFreeRequestSchema = z.strictObject({
  listingId: z.uuid("ID barang tidak valid"),
  quantity: quantitySchema,
  note: noteSchema,
});

const freeRequestIdSchema = z.uuid("ID permintaan tidak valid");

const rejectionReasonSchema = z
  .string()
  .trim()
  .max(300, "Alasan penolakan maksimal 300 karakter")
  .refine(
    (value) => value.length === 0 || value.length >= 2,
    "Alasan penolakan harus kosong atau berisi minimal 2 karakter",
  )
  .transform((value) => (value.length === 0 ? null : value))
  .nullable()
  .optional();

export const cancelFreeRequestSchema = z.strictObject({
  freeRequestId: freeRequestIdSchema,
});

export const approveFreeRequestSchema = z.strictObject({
  freeRequestId: freeRequestIdSchema,
});

export const rejectFreeRequestSchema = z.strictObject({
  freeRequestId: freeRequestIdSchema,
  rejectionReason: rejectionReasonSchema,
});

export const cancelFreeRequestApprovalSchema = z.strictObject({
  freeRequestId: freeRequestIdSchema,
});

export type CreateFreeRequestInput = z.infer<typeof createFreeRequestSchema>;
export type CancelFreeRequestInput = z.input<
  typeof cancelFreeRequestSchema
>;
export type ApproveFreeRequestInput = z.input<typeof approveFreeRequestSchema>;
export type RejectFreeRequestInput = z.input<typeof rejectFreeRequestSchema>;
export type CancelFreeRequestApprovalInput = z.input<
  typeof cancelFreeRequestApprovalSchema
>;
