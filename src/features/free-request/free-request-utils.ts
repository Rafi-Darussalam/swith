import type {
  RequesterFreeRequestItem,
  RequesterFreeRequestStatus,
} from "@/modules/free-request";

export type FreeRequestStatus = RequesterFreeRequestStatus;
export type FreeRequestItem = RequesterFreeRequestItem;

export const MAX_PENDING_FREE_REQUESTS = 5;
export const FREE_REQUEST_EXPIRY_DAYS = 14;
export const REAPPLY_COOLDOWN_MINUTES = 10;

const DATE_ONLY = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Jakarta",
});

const DATE_TIME = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Jakarta",
});

export const formatRequestDate = (iso: string) =>
  DATE_ONLY.format(new Date(iso));

export const formatRequestDateTime = (iso: string) =>
  `${DATE_TIME.format(new Date(iso))} WIB`;

export const buildWhatsappUrl = (whatsappNumber: string, itemTitle: string) => {
  const digits = whatsappNumber.replace(/\D/g, "");
  const normalized = digits.startsWith("0") ? `62${digits.slice(1)}` : digits;
  const message = `Halo, saya ingin koordinasi pengambilan barang gratis "${itemTitle}" melalui Swith.`;

  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
};
