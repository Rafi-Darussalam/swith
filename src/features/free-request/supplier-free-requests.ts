import { z } from "zod";

import { ApiClientError } from "@/lib/api-client";
import type { SupplierFreeRequestListItem } from "@/modules/free-request";
import type { ListingStatus } from "@/shared/schemas/listing";

export type SupplierFreeRequestStatus = SupplierFreeRequestListItem["status"];

export interface SupplierFreeRequestListingSummary {
  id: string;
  title: string;
  status: ListingStatus;
  stockQuantity: number;
  unit: string;
}

export type RequestFilter = "all" | "pending" | "approved" | "history";

export const REQUEST_FILTERS = [
  { value: "all", label: "Semua" },
  { value: "pending", label: "Menunggu" },
  { value: "approved", label: "Disetujui" },
  { value: "history", label: "Riwayat" },
] as const satisfies readonly { value: RequestFilter; label: string }[];

export const REQUEST_STATUS_LABELS: Record<SupplierFreeRequestStatus, string> =
  {
    pending: "Menunggu",
    approved: "Disetujui",
    rejected: "Ditolak",
    cancelled: "Dibatalkan",
    expired: "Kedaluwarsa",
    cancelled_by_supplier: "Dibatalkan Pemasok",
  };

export const REQUEST_STATUS_BADGE_CLASSES: Record<
  SupplierFreeRequestStatus,
  string
> = {
  pending: "border-transparent bg-warning text-warning-foreground",
  approved: "border-transparent bg-success text-success-foreground",
  rejected: "border-destructive/30 bg-destructive/10 text-destructive",
  cancelled: "border-border bg-secondary text-secondary-foreground",
  expired: "border-border bg-secondary text-secondary-foreground",
  cancelled_by_supplier: "border-border bg-secondary text-secondary-foreground",
};

export const LISTING_STATUS_LABELS: Record<ListingStatus, string> = {
  active: "Aktif",
  out_of_stock: "Habis",
  closed: "Ditutup",
};

export const LISTING_STATUS_VARIANTS: Record<
  ListingStatus,
  "default" | "secondary" | "outline"
> = {
  active: "default",
  out_of_stock: "secondary",
  closed: "outline",
};

const REQUESTER_TYPE_LABELS: Record<string, string> = {
  umkm: "UMKM",
  pengrajin: "Pengrajin",
  pengepul: "Pengepul",
  lainnya: "Lainnya",
};

export const getRequesterTypeLabel = (type: string) => {
  const label = REQUESTER_TYPE_LABELS[type];
  if (label !== undefined) {
    return label;
  }

  const trimmed = type.trim();
  return trimmed.length > 0 ? trimmed : "Lainnya";
};

export const isHistoryRequestStatus = (status: SupplierFreeRequestStatus) =>
  status !== "pending" && status !== "approved";

export const matchesRequestFilter = (
  status: SupplierFreeRequestStatus,
  filter: RequestFilter,
) => {
  if (filter === "all") {
    return true;
  }
  if (filter === "pending") {
    return status === "pending";
  }
  if (filter === "approved") {
    return status === "approved";
  }
  return isHistoryRequestStatus(status);
};

export interface RequestFilterCounts {
  all: number;
  pending: number;
  approved: number;
  history: number;
}

export const getRequestFilterCounts = (
  requests: readonly SupplierFreeRequestListItem[],
): RequestFilterCounts => {
  let pending = 0;
  let approved = 0;
  let history = 0;

  for (const request of requests) {
    if (request.status === "pending") {
      pending += 1;
      continue;
    }
    if (request.status === "approved") {
      approved += 1;
      continue;
    }
    history += 1;
  }

  return {
    all: requests.length,
    pending,
    approved,
    history,
  };
};

export const getApprovalBlockReason = (
  listing: Pick<
    SupplierFreeRequestListingSummary,
    "status" | "stockQuantity" | "unit"
  >,
  request: Pick<SupplierFreeRequestListItem, "quantity" | "unit">,
): string | null => {
  if (listing.status === "closed") {
    return "Postingan sudah ditutup. Permintaan tidak dapat disetujui.";
  }

  if (listing.status !== "active") {
    return "Stok barang sedang habis. Permintaan belum dapat disetujui.";
  }

  if (request.quantity > listing.stockQuantity) {
    return `Stok tersedia (${listing.stockQuantity} ${listing.unit}) lebih sedikit dari jumlah yang diminta (${request.quantity} ${request.unit}).`;
  }

  return null;
};

export const REJECTION_REASON_MIN_LENGTH = 2;
export const REJECTION_REASON_MAX_LENGTH = 300;

export const getRejectionReasonError = (rawReason: string): string | null => {
  const trimmed = rawReason.trim();

  if (trimmed.length === 0) {
    return null;
  }

  if (trimmed.length < REJECTION_REASON_MIN_LENGTH) {
    return `Alasan penolakan minimal ${REJECTION_REASON_MIN_LENGTH} karakter atau kosongkan.`;
  }

  if (trimmed.length > REJECTION_REASON_MAX_LENGTH) {
    return `Alasan penolakan maksimal ${REJECTION_REASON_MAX_LENGTH} karakter.`;
  }

  return null;
};

const SUBMITTED_AT_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Jakarta",
});

export const formatSubmittedAt = (submittedAt: string) => {
  const date = new Date(submittedAt);

  if (Number.isNaN(date.getTime())) {
    return submittedAt;
  }

  return SUBMITTED_AT_FORMATTER.format(date);
};

export const freeRequestContactSchema = z.object({
  counterpartyName: z.string().trim().min(1),
  whatsappNumber: z.string().trim().min(1),
  whatsappUrl: z.url().refine((value) => value.startsWith("https://wa.me/")),
});

export const freeRequestContactResponseSchema = z.object({
  data: freeRequestContactSchema,
});

export type FreeRequestContact = z.infer<typeof freeRequestContactSchema>;

export const parseFreeRequestContactPayload = (
  payload: unknown,
): FreeRequestContact => {
  const parsed = freeRequestContactResponseSchema.safeParse(payload);

  if (!parsed.success) {
    throw new ApiClientError(
      "Respons kontak dari server tidak sesuai.",
      200,
      "INVALID_RESPONSE",
    );
  }

  return parsed.data.data;
};

export const getContactErrorMessage = (error: unknown) => {
  if (error instanceof ApiClientError) {
    if (error.status === 401) {
      return "Sesi Anda telah berakhir. Silakan login kembali untuk membuka kontak.";
    }
    if (error.status === 403) {
      return "Anda tidak memiliki akses untuk membuka kontak permintaan ini.";
    }
    if (error.status === 404) {
      return "Permintaan tidak ditemukan.";
    }
    if (error.status === 409) {
      return "Kontak hanya tersedia selama permintaan berstatus Disetujui.";
    }

    return error.message;
  }

  return "Kontak belum dapat diambil karena gangguan jaringan. Silakan coba lagi.";
};
