import type { SupplierBusinessType } from "@/shared/schemas/profile";

export const BUSINESS_TYPE_LABELS: Record<SupplierBusinessType, string> = {
  pabrik: "Pabrik",
  toko: "Toko",
  bengkel: "Bengkel",
  lainnya: "Lainnya",
};

export const SUBMISSION_TYPE_LABELS = {
  initial: "Pengajuan awal",
  revision: "Revisi",
} as const;

export const REVISION_FIELD_LABELS: Record<string, string> = {
  businessName: "Nama usaha",
  businessType: "Jenis usaha",
  regencyName: "Kota/kabupaten",
  districtName: "Kecamatan",
  whatsappNumber: "WhatsApp",
};

const dateTimeFormatter = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Jakarta",
});

const currencyFormatter = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

export const formatDateTime = (iso: string) =>
  `${dateTimeFormatter.format(new Date(iso))} WIB`;

export const formatCurrency = (amount: number) =>
  currencyFormatter.format(amount);

const BYTES_PER_KB = 1024;
const BYTES_PER_MB = BYTES_PER_KB * BYTES_PER_KB;

export const formatFileSize = (sizeBytes: number) => {
  if (sizeBytes >= BYTES_PER_MB) {
    return `${(sizeBytes / BYTES_PER_MB).toFixed(1)} MB`;
  }

  return `${Math.max(1, Math.round(sizeBytes / BYTES_PER_KB))} KB`;
};

const MIME_LABELS: Record<string, string> = {
  "application/pdf": "PDF",
  "image/jpeg": "JPEG",
  "image/png": "PNG",
  "image/webp": "WebP",
};

export const formatMimeType = (mimeType: string) =>
  MIME_LABELS[mimeType] ?? mimeType;

export const formatRevisionValue = (field: string, value: string) => {
  if (field === "businessType" && value in BUSINESS_TYPE_LABELS) {
    return BUSINESS_TYPE_LABELS[value as SupplierBusinessType];
  }

  return value;
};
