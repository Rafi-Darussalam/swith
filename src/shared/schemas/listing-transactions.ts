import { z } from "zod";

export const createOrderSchema = z.strictObject({
  listingId: z.uuid("ID barang tidak valid"),
  quantity: z
    .number()
    .int("Jumlah harus berupa bilangan bulat")
    .min(1, "Jumlah minimal 1"),
  expectedUnitPrice: z
    .number()
    .int("Harga pembanding tidak valid")
    .min(1, "Harga pembanding tidak valid")
    .max(Number.MAX_SAFE_INTEGER, "Harga pembanding tidak valid"),
});

export type CreateOrderInput = z.infer<typeof createOrderSchema>;

export const createFreeRequestSchema = z.strictObject({
  listingId: z.uuid("ID barang tidak valid"),
  quantity: z
    .number()
    .int("Jumlah harus berupa bilangan bulat")
    .min(1, "Jumlah minimal 1"),
  note: z
    .string()
    .trim()
    .max(300, "Catatan maksimal 300 karakter")
    .refine((value) => value.length === 0 || value.length >= 2, {
      message: "Catatan minimal 2 karakter",
    })
    .optional(),
});

export type CreateFreeRequestInput = z.infer<typeof createFreeRequestSchema>;
