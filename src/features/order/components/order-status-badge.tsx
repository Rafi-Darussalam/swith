import { Badge } from "@/components/ui/badge";
import type { OrderSettlement } from "@/features/order/dummy-orders";
import type {
  DisputeDecision,
  OrderStatus,
  SettlementStatus,
} from "@/generated/prisma/enums";
import { cn } from "@/lib/utils";

const STATUS_STYLE: Record<OrderStatus, { label: string; tone: string }> = {
  pending_payment: {
    label: "Menunggu pembayaran",
    tone: "bg-warning text-warning-foreground",
  },
  paid: {
    label: "Dibayar · Dana tertahan",
    tone: "bg-info text-info-foreground",
  },
  disputed: {
    label: "Dilaporkan",
    tone: "bg-destructive/10 text-destructive",
  },
  completed: {
    label: "Selesai",
    tone: "bg-success text-success-foreground",
  },
  refunded: {
    label: "Dikembalikan",
    tone: "bg-secondary text-secondary-foreground",
  },
  cancelled: {
    label: "Dibatalkan",
    tone: "bg-muted text-muted-foreground",
  },
};

const SETTLEMENT_STATUS_LABELS: Record<SettlementStatus, string> = {
  pending: "Menunggu",
  processing: "Diproses",
  pending_compliance: "Menunggu Verifikasi Kepatuhan",
  failed: "Gagal",
  rejected: "Ditolak",
  reversed: "Dibatalkan Bank (Reversed)",
  manual_review: "Menunggu Tinjauan Manual",
  succeeded: "Berhasil",
};

const SETTLEMENT_TYPE_LABELS: Record<
  OrderSettlement["type"],
  Record<OrderSettlement["status"], string>
> = {
  payout: {
    pending: "Pelepasan dana menunggu",
    processing: "Pelepasan dana diproses",
    pending_compliance: "Pelepasan dana menunggu verifikasi kepatuhan",
    failed: "Pelepasan dana tertunda",
    rejected: "Pelepasan dana ditolak",
    reversed: "Pelepasan dana dibatalkan bank",
    manual_review: "Pelepasan dana tinjauan manual",
    succeeded: "Dana dilepas",
  },
  refund: {
    pending: "Pengembalian dana menunggu",
    processing: "Pengembalian dana diproses",
    pending_compliance: "Pengembalian dana menunggu verifikasi kepatuhan",
    failed: "Pengembalian dana tertunda",
    rejected: "Pengembalian dana ditolak",
    reversed: "Pengembalian dana dibatalkan bank",
    manual_review: "Pengembalian dana tinjauan manual",
    succeeded: "Dana dikembalikan",
  },
};

const DISPUTE_DECISION_LABELS: Record<DisputeDecision, string> = {
  release_to_supplier: "Dana dilepas ke Pemasok",
  refund_to_requester: "Dana dikembalikan ke Peminta",
};

export const formatRupiah = (amount: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount);

export const OrderStatusBadge = ({ status }: { status: OrderStatus }) => (
  <Badge
    variant="outline"
    className={cn("border-transparent", STATUS_STYLE[status].tone)}
  >
    {STATUS_STYLE[status].label}
  </Badge>
);

type SettlementStatusBadgeProps =
  | { status: SettlementStatus; settlement?: never }
  | { settlement: OrderSettlement; status?: never };

export const SettlementStatusBadge = (props: SettlementStatusBadgeProps) => {
  if (props.settlement !== undefined) {
    const { settlement } = props;

    return (
      <Badge
        variant="outline"
        className={cn(
          "border-transparent",
          settlement.status === "failed"
            ? "bg-warning text-warning-foreground"
            : "bg-muted text-muted-foreground",
        )}
      >
        {SETTLEMENT_TYPE_LABELS[settlement.type][settlement.status]}
      </Badge>
    );
  }

  return (
    <Badge variant="outline">{SETTLEMENT_STATUS_LABELS[props.status]}</Badge>
  );
};

export const getDisputeDecisionLabel = (decision: DisputeDecision) =>
  DISPUTE_DECISION_LABELS[decision];
