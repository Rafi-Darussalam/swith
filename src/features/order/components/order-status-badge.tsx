import { Badge } from "@/components/ui/badge";
import type {
  DisputeDecision,
  OrderStatus,
  SettlementStatus,
} from "@/generated/prisma/enums";

const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending_payment: "Menunggu pembayaran",
  paid: "Dibayar",
  completed: "Selesai",
  cancelled: "Dibatalkan",
  disputed: "Dilaporkan",
  refunded: "Dikembalikan",
};

const ORDER_STATUS_VARIANTS: Record<
  OrderStatus,
  "outline" | "secondary" | "default" | "destructive"
> = {
  pending_payment: "outline",
  paid: "secondary",
  completed: "default",
  cancelled: "outline",
  disputed: "destructive",
  refunded: "secondary",
};

const SETTLEMENT_STATUS_LABELS: Record<SettlementStatus, string> = {
  pending: "Menunggu",
  processing: "Diproses",
  failed: "Gagal",
  succeeded: "Berhasil",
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
  <Badge variant={ORDER_STATUS_VARIANTS[status]}>
    {ORDER_STATUS_LABELS[status]}
  </Badge>
);

export const SettlementStatusBadge = ({
  status,
}: {
  status: SettlementStatus;
}) => <Badge variant="outline">{SETTLEMENT_STATUS_LABELS[status]}</Badge>;

export const getDisputeDecisionLabel = (decision: DisputeDecision) =>
  DISPUTE_DECISION_LABELS[decision];
