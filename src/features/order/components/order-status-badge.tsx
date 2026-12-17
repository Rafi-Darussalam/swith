import { Badge } from "@/components/ui/badge";
import type { OrderCardSettlement } from "@/features/order/utils/order-ui-utils";
import type {
  DisputeDecision,
  OrderStatus,
  SettlementStatus,
  SettlementType,
} from "@/generated/prisma/enums";
import { cn } from "@/lib/utils";

const STATUS_STYLE: Record<OrderStatus, { label: string; tone: string }> = {
  pending_payment: {
    label: "Menunggu pembayaran",
    tone: "bg-warning text-warning-foreground",
  },
  paid: {
    label: "Pembayaran berhasil · Escrow aktif",
    tone: "bg-info text-info-foreground",
  },
  disputed: {
    label: "Dilaporkan",
    tone: "bg-destructive/10 text-destructive",
  },
  completed: {
    label: "Pesanan selesai",
    tone: "bg-success text-success-foreground",
  },
  refunded: {
    label: "Dikembalikan",
    tone: "bg-secondary text-secondary-foreground",
  },
  cancelled: {
    label: "Pesanan dibatalkan",
    tone: "bg-muted text-muted-foreground",
  },
};

const SETTLEMENT_STATUS_LABELS: Record<SettlementStatus, string> = {
  pending: "Settlement menunggu",
  processing: "Settlement sedang diproses",
  pending_compliance: "Menunggu pemeriksaan provider",
  failed: "Proses settlement gagal",
  rejected: "Proses settlement ditolak",
  reversed: "Settlement dibatalkan bank",
  manual_review: "Membutuhkan pemeriksaan manual",
  succeeded: "Settlement berhasil",
};

const SETTLEMENT_TYPE_LABELS: Record<
  SettlementType,
  Record<SettlementStatus, string>
> = {
  payout: {
    pending: "Pelepasan dana menunggu",
    processing: "Pelepasan dana sedang diproses",
    pending_compliance: "Pelepasan dana menunggu pemeriksaan provider",
    failed: "Pelepasan dana gagal",
    rejected: "Pelepasan dana ditolak",
    reversed: "Pelepasan dana dibatalkan bank",
    manual_review: "Pelepasan dana membutuhkan pemeriksaan manual",
    succeeded: "Dana dilepas",
  },
  refund: {
    pending: "Pengembalian dana menunggu",
    processing: "Pengembalian dana sedang diproses",
    pending_compliance: "Pengembalian dana menunggu pemeriksaan provider",
    failed: "Pengembalian dana gagal",
    rejected: "Pengembalian dana ditolak",
    reversed: "Pengembalian dana dibatalkan bank",
    manual_review: "Pengembalian dana membutuhkan pemeriksaan manual",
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
  | { settlement: OrderCardSettlement; status?: never };

const getSettlementBadgeTone = (status: SettlementStatus) => {
  if (status === "succeeded") {
    return "bg-success text-success-foreground";
  }

  if (
    status === "failed" ||
    status === "rejected" ||
    status === "reversed" ||
    status === "manual_review" ||
    status === "pending_compliance"
  ) {
    return "bg-warning text-warning-foreground";
  }

  return "bg-muted text-muted-foreground";
};

export const SettlementStatusBadge = (props: SettlementStatusBadgeProps) => {
  if (props.settlement !== undefined) {
    const { settlement } = props;

    return (
      <Badge
        variant="outline"
        className={cn(
          "border-transparent",
          getSettlementBadgeTone(settlement.status),
        )}
      >
        {SETTLEMENT_TYPE_LABELS[settlement.type][settlement.status]}
      </Badge>
    );
  }

  return (
    <Badge
      variant="outline"
      className={cn("border-transparent", getSettlementBadgeTone(props.status))}
    >
      {SETTLEMENT_STATUS_LABELS[props.status]}
    </Badge>
  );
};

export const getDisputeDecisionLabel = (decision: DisputeDecision) =>
  DISPUTE_DECISION_LABELS[decision];
