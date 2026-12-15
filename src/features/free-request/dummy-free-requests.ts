export type FreeRequestStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "expired"
  | "cancelled"
  | "cancelled_by_supplier";

export interface FreeRequestItem {
  id: string;
  listingId: string;
  listingTitle: string;
  listingUnit: string;
  quantity: number;
  note?: string;
  thumbnailUrl?: string;
  supplierName: string;
  supplierLocation: string;
  supplierVerified: boolean;
  supplierWhatsapp?: string;
  status: FreeRequestStatus;
  rejectionReason?: string;
  createdAt: string;
  expiresAt: string;
  decidedAt?: string;
  cancelledAt?: string;
}

export const MAX_PENDING_FREE_REQUESTS = 5;
export const FREE_REQUEST_EXPIRY_DAYS = 14;
export const REAPPLY_COOLDOWN_MINUTES = 10;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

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

export const getDaysRemaining = (expiresAt: string, now = Date.now()) => {
  const diff = new Date(expiresAt).getTime() - now;

  return Math.max(0, Math.ceil(diff / MS_PER_DAY));
};

export const buildWhatsappUrl = (whatsappNumber: string, itemTitle: string) => {
  const digits = whatsappNumber.replace(/\D/g, "");
  const normalized = digits.startsWith("0") ? `62${digits.slice(1)}` : digits;
  const message = `Halo, saya ingin koordinasi pengambilan barang gratis "${itemTitle}" melalui Swith.`;

  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
};

export const DUMMY_FREE_REQUESTS: FreeRequestItem[] = [
  {
    id: "0193d920-5555-7000-8000-998877665501",
    listingId: "0193d8b4-7c2a-7b10-9e4f-1a2b3c4d5e01",
    listingTitle: "Kain Katun Sisa Potongan Konveksi",
    listingUnit: "meter",
    quantity: 35,
    note: "Untuk produksi tas kanvas UMKM minggu ini.",
    supplierName: "CV Tekstil Nusantara",
    supplierLocation: "Kota Bandung",
    supplierVerified: true,
    supplierWhatsapp: "6281234567890",
    status: "approved",
    createdAt: "2026-12-14T03:15:00Z",
    expiresAt: "2026-12-28T03:15:00Z",
    decidedAt: "2026-12-14T08:40:00Z",
  },
  {
    id: "0193d920-5555-7000-8000-998877665502",
    listingId: "0193d8b4-7c2a-7b10-9e4f-1a2b3c4d5e02",
    listingTitle: "Potongan Kayu Pinus Sisa Furnitur",
    listingUnit: "kg",
    quantity: 40,
    note: "Dibutuhkan untuk kerajinan bingkai foto.",
    supplierName: "UD Karya Kayu Mandiri",
    supplierLocation: "Kab. Jepara",
    supplierVerified: true,
    status: "pending",
    createdAt: "2026-12-12T06:20:00Z",
    expiresAt: "2026-12-26T06:20:00Z",
  },
  {
    id: "0193d920-5555-7000-8000-998877665503",
    listingId: "0193d8b4-7c2a-7b10-9e4f-1a2b3c4d5e03",
    listingTitle: "Sisa Lembaran Kulit Sintetis Warna Netral",
    listingUnit: "lembar",
    quantity: 12,
    note: "Akan dipakai sebagai pelapis dompet dan gantungan kunci.",
    supplierName: "PT Sentra Kulit Garut",
    supplierLocation: "Kab. Garut",
    supplierVerified: true,
    status: "pending",
    createdAt: "2026-12-10T09:05:00Z",
    expiresAt: "2026-12-24T09:05:00Z",
  },
  {
    id: "0193d920-5555-7000-8000-998877665504",
    listingId: "0193d8b4-7c2a-7b10-9e4f-1a2b3c4d5e04",
    listingTitle: "Kardus Lipat Bekas Kemasan Bersih",
    listingUnit: "lembar",
    quantity: 60,
    supplierName: "PT Logistik Prima",
    supplierLocation: "Kota Surabaya",
    supplierVerified: true,
    status: "rejected",
    rejectionReason:
      "Stok sudah diprioritaskan untuk pengambilan di area Surabaya.",
    createdAt: "2026-12-05T04:30:00Z",
    expiresAt: "2026-12-19T04:30:00Z",
    decidedAt: "2026-12-06T02:10:00Z",
  },
  {
    id: "0193d920-5555-7000-8000-998877665505",
    listingId: "0193d8b4-7c2a-7b10-9e4f-1a2b3c4d5e05",
    listingTitle: "Pipa PVC Potongan Sisa Proyek",
    listingUnit: "batang",
    quantity: 20,
    note: "Untuk rangka rak hidroponik kelompok tani kota.",
    supplierName: "CV Bangun Material Jaya",
    supplierLocation: "Kota Semarang",
    supplierVerified: true,
    status: "cancelled_by_supplier",
    createdAt: "2026-12-01T07:00:00Z",
    expiresAt: "2026-12-15T07:00:00Z",
    decidedAt: "2026-12-02T03:00:00Z",
    cancelledAt: "2026-12-04T10:15:00Z",
  },
  {
    id: "0193d920-5555-7000-8000-998877665506",
    listingId: "0193d8b4-7c2a-7b10-9e4f-1a2b3c4d5e06",
    listingTitle: "Botol Kaca Bening 250 ml Tanpa Tutup",
    listingUnit: "pcs",
    quantity: 100,
    supplierName: "UD Kemas Sejahtera",
    supplierLocation: "Kota Yogyakarta",
    supplierVerified: true,
    status: "expired",
    createdAt: "2026-11-25T05:00:00Z",
    expiresAt: "2026-12-09T05:00:00Z",
  },
];
