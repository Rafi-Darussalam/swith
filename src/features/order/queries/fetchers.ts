import {
  type CurrentUserMeData,
  meResponseSchema,
  orderDetailResponseSchema,
} from "@/features/order/schemas/order-client-schema";
import { fetchJson } from "@/lib/api-client";
import type { OrderDetailOutput } from "@/modules/order/order-schema";

export const fetchCurrentUserMe = async (
  signal?: AbortSignal,
): Promise<CurrentUserMeData> => {
  const result = await fetchJson("/api/v1/me", meResponseSchema, {
    signal,
    cache: "no-store",
    fallbackErrorMessage: "Gagal memeriksa status akun Anda.",
    invalidFormatMessage: "Format data akun tidak sesuai.",
  });

  return result.data;
};

export const fetchOrderDetail = async (
  orderId: string,
  signal?: AbortSignal,
): Promise<OrderDetailOutput> => {
  const result = await fetchJson(
    `/api/v1/orders/${encodeURIComponent(orderId)}`,
    orderDetailResponseSchema,
    {
      signal,
      cache: "no-store",
      fallbackErrorMessage: "Gagal memuat status terbaru pesanan.",
      invalidFormatMessage: "Format detail pesanan dari server tidak sesuai.",
    },
  );

  return result.data;
};
