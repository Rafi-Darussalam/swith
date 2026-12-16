import { z } from "zod";

export const ORDER_QUANTITY_MIN = 1;
export const ORDER_QUANTITY_MAX = 1_000_000;
export const ORDER_UNIT_PRICE_MIN = 1;
export const ORDER_UNIT_PRICE_MAX = Number.MAX_SAFE_INTEGER;
export const MAX_PENDING_ORDERS_PER_REQUESTER = 3;
export const ORDER_PAYMENT_WINDOW_MS = 60 * 60 * 1000;

export const createOrderInputSchema = z.strictObject({
  listingId: z.uuid("ID barang tidak valid."),
  quantity: z
    .number({ message: "Jumlah pesanan wajib berupa angka." })
    .int("Jumlah pesanan harus berupa bilangan bulat.")
    .min(ORDER_QUANTITY_MIN, "Jumlah pesanan minimal 1.")
    .max(ORDER_QUANTITY_MAX, "Jumlah pesanan maksimal 1.000.000."),
  expectedUnitPrice: z
    .number({ message: "Harga satuan wajib berupa angka." })
    .int("Harga satuan harus berupa bilangan bulat.")
    .min(ORDER_UNIT_PRICE_MIN, "Harga satuan minimal Rp1.")
    .max(ORDER_UNIT_PRICE_MAX, "Harga satuan melebihi batas yang aman."),
});

export type CreateOrderInput = z.infer<typeof createOrderInputSchema>;

export interface CreateOrderOutput {
  id: string;
  orderCode: string;
  status: "pending_payment";
  quantity: number;
  unitPriceSnapshot: number;
  totalAmount: number;
  listingTitleSnapshot: string;
  listingUnitSnapshot: string;
  paymentExpiresAt: string;
  createdAt: string;
}
