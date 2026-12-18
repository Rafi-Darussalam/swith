import type {
  DisputeDecision,
  OrderStatus,
  SettlementStatus,
  SettlementType,
} from "@/generated/prisma/enums";
import type { RequesterOrderListItem } from "@/modules/order/order-schema";

export interface OrderCardSettlement {
  type: SettlementType;
  status: SettlementStatus;
  settledAt: string | null;
}

export interface OrderCardItem {
  id: string;
  orderCode: string;
  listingId: string;
  listingTitle: string;
  listingUnit: string;
  quantity: number;
  unitPrice: number;
  totalAmount: number;
  supplierName: string;
  supplierLocation: string;
  supplierVerified: boolean;
  counterpartyWhatsappUrl: string | null;
  status: OrderStatus;
  createdAt: string;
  paymentExpiresAt: string;
  paidAt: string | null;
  autoConfirmAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  settlement: OrderCardSettlement | null;
  disputeDecision: DisputeDecision | null;
}

const RUPIAH_FORMATTER = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

const DATE_TIME_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Jakarta",
});

const DATE_ONLY_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Jakarta",
});

export const formatOrderRupiah = (amount: number): string =>
  RUPIAH_FORMATTER.format(amount).replace(/\s/g, "");

export const formatOrderDateTime = (iso: string): string =>
  `${DATE_TIME_FORMATTER.format(new Date(iso))} WIB`;

export const formatOrderDate = (iso: string): string =>
  DATE_ONLY_FORMATTER.format(new Date(iso));

export const formatSupplierLocation = (
  districtName: string | null,
  regencyName: string | null,
): string => {
  const district = districtName?.trim() ?? "";
  const regency = regencyName?.trim() ?? "";

  if (district !== "" && regency !== "") {
    return `${district}, ${regency}`;
  }

  if (regency !== "") {
    return regency;
  }

  if (district !== "") {
    return district;
  }

  return "Lokasi tidak dicantumkan";
};

export const toOrderCardItem = (
  order: RequesterOrderListItem,
): OrderCardItem => {
  const settlement: OrderCardSettlement | null =
    order.settlement !== null
      ? {
          type: order.settlement.settlementType,
          status: order.settlement.status,
          settledAt: order.settlement.settledAt,
        }
      : order.settlementStatus !== null
        ? {
            type: order.status === "refunded" ? "refund" : "payout",
            status: order.settlementStatus,
            settledAt: null,
          }
        : null;

  return {
    id: order.id,
    orderCode: order.orderCode,
    listingId: order.listingId,
    listingTitle: order.listingTitleSnapshot,
    listingUnit: order.listingUnitSnapshot,
    quantity: order.quantity,
    unitPrice: order.unitPriceSnapshot,
    totalAmount: order.totalAmount,
    supplierName:
      order.supplierBusinessName !== null &&
      order.supplierBusinessName.trim() !== ""
        ? order.supplierBusinessName
        : "Pemasok terdaftar",
    supplierLocation: formatSupplierLocation(
      order.supplierDistrictName,
      order.supplierRegencyName,
    ),
    supplierVerified: order.supplierVerified,
    counterpartyWhatsappUrl: order.counterpartyWhatsappUrl,
    status: order.status,
    createdAt: order.createdAt,
    paymentExpiresAt: order.paymentExpiresAt,
    paidAt: order.paidAt,
    autoConfirmAt: order.autoConfirmAt,
    completedAt: order.completedAt,
    cancelledAt: order.cancelledAt,
    settlement,
    disputeDecision: order.disputeDecision,
  };
};

const POLLING_SETTLEMENT_STATUSES = new Set<SettlementStatus>([
  "pending",
  "processing",
  "pending_compliance",
]);

export const shouldPollOrderDetail = (params: {
  status: OrderStatus;
  settlementStatus: SettlementStatus | null | undefined;
}): boolean => {
  if (params.status === "pending_payment") {
    return true;
  }

  if (
    params.settlementStatus !== null &&
    params.settlementStatus !== undefined &&
    POLLING_SETTLEMENT_STATUSES.has(params.settlementStatus)
  ) {
    return true;
  }

  return false;
};

export const getOrderStatusSummaryText = (status: OrderStatus): string => {
  switch (status) {
    case "pending_payment":
      return "Menunggu pembayaran";
    case "paid":
      return "Pembayaran berhasil · Dana ditahan di escrow";
    case "cancelled":
      return "Pesanan dibatalkan";
    case "completed":
      return "Pesanan selesai";
    case "disputed":
      return "Pesanan dilaporkan · Menunggu keputusan Admin";
    case "refunded":
      return "Dana dikembalikan ke Peminta";
  }
};

export const getSettlementStatusSummaryText = (
  status: SettlementStatus,
  settlementType: SettlementType = "payout",
): {
  title: string;
  description: string;
  tone: "info" | "success" | "warning";
} => {
  const actionNoun =
    settlementType === "refund" ? "pengembalian dana" : "pelepasan dana";
  const actionNounCapitalized =
    settlementType === "refund" ? "Pengembalian dana" : "Pelepasan dana";

  switch (status) {
    case "pending":
      return {
        title: `${actionNounCapitalized} menunggu diproses`,
        description: `Permintaan ${actionNoun} masuk dalam antrean penyedia pembayaran.`,
        tone: "info",
      };
    case "processing":
      return {
        title: `${actionNounCapitalized} sedang diproses`,
        description: `Penyedia pembayaran sedang memproses ${actionNoun}. Status akan diperbarui otomatis.`,
        tone: "info",
      };
    case "pending_compliance":
      return {
        title: "Menunggu pemeriksaan penyedia pembayaran",
        description: `Proses ${actionNoun} sedang menjalani verifikasi kepatuhan oleh penyedia pembayaran.`,
        tone: "warning",
      };
    case "manual_review":
      return {
        title: "Membutuhkan pemeriksaan manual",
        description: `Proses ${actionNoun} memerlukan peninjauan manual sebelum dapat diselesaikan.`,
        tone: "warning",
      };
    case "failed":
    case "rejected":
    case "reversed":
      return {
        title: "Proses settlement gagal",
        description: `Proses ${actionNoun} mengalami kendala atau dibatalkan bank (${status}). Sistem akan menjadwalkan pemeriksaan ulang.`,
        tone: "warning",
      };
    case "succeeded":
      return {
        title:
          settlementType === "refund"
            ? "Dana berhasil dikembalikan"
            : "Dana berhasil dilepas ke pemasok",
        description: `Settlement ${actionNoun} telah selesai diverifikasi oleh sistem.`,
        tone: "success",
      };
  }
};

export const validateOrderQuantityInput = (
  rawQuantity: number,
  stockQuantity: number,
): string | null => {
  if (stockQuantity <= 0) {
    return "Stok barang sedang habis.";
  }

  if (!Number.isFinite(rawQuantity) || !Number.isInteger(rawQuantity)) {
    return "Jumlah pesanan harus berupa bilangan bulat.";
  }

  if (rawQuantity < 1) {
    return "Jumlah pesanan minimal 1.";
  }

  if (rawQuantity > stockQuantity) {
    return `Jumlah pesanan tidak boleh melebihi stok tersedia (${stockQuantity}).`;
  }

  return null;
};
