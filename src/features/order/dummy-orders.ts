export type OrderStatus =
  | "pending_payment"
  | "paid"
  | "completed"
  | "cancelled"
  | "disputed"
  | "refunded";

export interface OrderSettlement {
  type: "payout" | "refund";
  status: "pending" | "processing" | "failed" | "succeeded";
  settledAt?: string;
}

export interface OrderDispute {
  reason: string;
  createdAt: string;
  decision?: "release_to_supplier" | "refund_to_requester";
  decisionNote?: string;
}

export interface OrderListItem {
  id: string;
  orderCode: string;
  listingTitle: string;
  listingUnit: string;
  quantity: number;
  unitPrice: number;
  totalAmount: number;
  supplierName: string;
  supplierLocation: string;
  supplierVerified: boolean;
  /** Legacy phone-number field used by dummy/preview fixtures. */
  supplierWhatsapp?: string;
  /** Server-generated WhatsApp deep link (authoritative for real orders). */
  supplierWhatsappUrl?: string;
  status: OrderStatus;
  createdAt: string;
  paymentExpiresAt: string;
  autoConfirmAt?: string;
  completedAt?: string;
  cancelledAt?: string;
  cancelReason?: string;
  settlement?: OrderSettlement;
  dispute?: OrderDispute;
}

const RUPIAH = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

const DATE_TIME = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Jakarta",
});

const DATE_ONLY = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Jakarta",
});

export const formatRupiah = (amount: number): string =>
  RUPIAH.format(amount).replace(/\s/g, "");

export const formatOrderDateTime = (iso: string): string =>
  `${DATE_TIME.format(new Date(iso))} WIB`;

export const formatOrderDate = (iso: string): string =>
  DATE_ONLY.format(new Date(iso));

export const buildSupplierWhatsAppUrl = (
  phone: string,
  orderCode: string,
  title: string,
): string => {
  const digits = phone.replace(/\D/g, "");
  const normalized = digits.startsWith("0") ? `62${digits.slice(1)}` : digits;
  const text = encodeURIComponent(
    `Halo, saya ingin mengoordinasikan pengambilan pesanan ${orderCode} (${title}) di Swith.`,
  );

  return `https://wa.me/${normalized}?text=${text}`;
};

export const canViewSupplierContact = (status: OrderStatus): boolean =>
  status !== "pending_payment" && status !== "cancelled";

export const DUMMY_ORDERS: OrderListItem[] = [
  {
    id: "ord-20261215-0142",
    orderCode: "SWT-20261215-0142",
    listingTitle: "Sisa Kain Denim Indigo 12oz Roll",
    listingUnit: "meter",
    quantity: 25,
    unitPrice: 18000,
    totalAmount: 450000,
    supplierName: "CV Tekstil Jaya Mandiri",
    supplierLocation: "Dayeuhkolot, Kab. Bandung",
    supplierVerified: true,
    status: "pending_payment",
    createdAt: "2026-12-15T09:42:00Z",
    paymentExpiresAt: "2026-12-15T10:42:00Z",
  },
  {
    id: "ord-20261213-0118",
    orderCode: "SWT-20261213-0118",
    listingTitle: "Potongan Kayu Jati Belanda Grade B",
    listingUnit: "kg",
    quantity: 40,
    unitPrice: 12500,
    totalAmount: 500000,
    supplierName: "UD Kayu Lestari Bandung",
    supplierLocation: "Bojongloa Kaler, Kota Bandung",
    supplierVerified: true,
    supplierWhatsapp: "081234567890",
    status: "paid",
    createdAt: "2026-12-13T03:15:00Z",
    paymentExpiresAt: "2026-12-13T04:15:00Z",
    autoConfirmAt: "2026-12-20T03:24:00Z",
  },
  {
    id: "ord-20261211-0105",
    orderCode: "SWT-20261211-0105",
    listingTitle: "Lembaran Akrilik Bening 3mm Potongan Rapi",
    listingUnit: "lembar",
    quantity: 12,
    unitPrice: 35000,
    totalAmount: 420000,
    supplierName: "Bengkel Reklame Sinar Abadi",
    supplierLocation: "Coblong, Kota Bandung",
    supplierVerified: true,
    supplierWhatsapp: "081398765432",
    status: "disputed",
    createdAt: "2026-12-11T02:05:00Z",
    paymentExpiresAt: "2026-12-11T03:05:00Z",
    dispute: {
      reason:
        "Ketebalan lembaran sebagian hanya 2mm dan terdapat retak di sudut 4 lembar, tidak sesuai deskripsi.",
      createdAt: "2026-12-12T07:30:00Z",
    },
  },
  {
    id: "ord-20261208-0094",
    orderCode: "SWT-20261208-0094",
    listingTitle: "Kardus Bergelombang Double Wall Surplus",
    listingUnit: "pcs",
    quantity: 120,
    unitPrice: 3500,
    totalAmount: 420000,
    supplierName: "PT Kemas Nusantara",
    supplierLocation: "Cimahi Selatan, Kota Cimahi",
    supplierVerified: true,
    supplierWhatsapp: "081511223344",
    status: "completed",
    createdAt: "2026-12-08T07:20:00Z",
    paymentExpiresAt: "2026-12-08T08:20:00Z",
    completedAt: "2026-12-10T04:15:00Z",
    settlement: {
      type: "payout",
      status: "succeeded",
      settledAt: "2026-12-10T04:15:00Z",
    },
  },
  {
    id: "ord-20261204-0077",
    orderCode: "SWT-20261204-0077",
    listingTitle: "Potongan Kulit Sintetis Warna Cokelat Tua",
    listingUnit: "kg",
    quantity: 15,
    unitPrice: 28000,
    totalAmount: 420000,
    supplierName: "Sentra Tas Cibaduyut Sejahtera",
    supplierLocation: "Bojongloa Kidul, Kota Bandung",
    supplierVerified: true,
    supplierWhatsapp: "081722334455",
    status: "refunded",
    createdAt: "2026-12-04T05:10:00Z",
    paymentExpiresAt: "2026-12-04T06:10:00Z",
    settlement: {
      type: "refund",
      status: "succeeded",
      settledAt: "2026-12-06T09:00:00Z",
    },
    dispute: {
      reason:
        "Sebagian besar bahan terkelupas dan lembap sehingga tidak dapat dipakai untuk produksi.",
      createdAt: "2026-12-05T08:40:00Z",
      decision: "refund_to_requester",
      decisionNote:
        "Kondisi fisik tidak sesuai deskripsi postingan. Dana dikembalikan penuh ke peminta.",
    },
  },
  {
    id: "ord-20261201-0059",
    orderCode: "SWT-20261201-0059",
    listingTitle: "Palet Plastik Heavy Duty Bekas Gudang",
    listingUnit: "unit",
    quantity: 8,
    unitPrice: 85000,
    totalAmount: 680000,
    supplierName: "CV Logistik Prima Jabar",
    supplierLocation: "Padalarang, Kab. Bandung Barat",
    supplierVerified: true,
    status: "cancelled",
    createdAt: "2026-12-01T08:00:00Z",
    paymentExpiresAt: "2026-12-01T09:00:00Z",
    cancelledAt: "2026-12-01T09:00:00Z",
    cancelReason: "Pembayaran melewati batas waktu 60 menit.",
  },
];
