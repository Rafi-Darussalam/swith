import { Badge } from "@/components/ui/badge";
import type {
  OrderSettlement,
  OrderStatus,
} from "@/features/order/dummy-orders";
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

const SETTLEMENT_LABELS: Record<
  OrderSettlement["type"],
  Record<OrderSettlement["status"], string>
> = {
  payout: {
    pending: "Pelepasan dana menunggu",
    processing: "Pelepasan dana diproses",
    failed: "Pelepasan dana tertunda",
    succeeded: "Dana dilepas",
  },
  refund: {
    pending: "Pengembalian dana menunggu",
    processing: "Pengembalian dana diproses",
    failed: "Pengembalian dana tertunda",
    succeeded: "Dana dikembalikan",
  },
};

export const OrderStatusBadge = ({ status }: { status: OrderStatus }) => (
  <Badge
    variant="outline"
    className={cn("border-transparent", STATUS_STYLE[status].tone)}
  >
    {STATUS_STYLE[status].label}
  </Badge>
);

export const SettlementStatusBadge = ({
  settlement,
}: {
  settlement: OrderSettlement;
}) => (
  <Badge
    variant="outline"
    className={cn(
      "border-transparent",
      settlement.status === "failed"
        ? "bg-warning text-warning-foreground"
        : "bg-muted text-muted-foreground",
    )}
  >
    {SETTLEMENT_LABELS[settlement.type][settlement.status]}
  </Badge>
);
