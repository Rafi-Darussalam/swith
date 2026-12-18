import { Badge } from "@/components/ui/badge";
import type {
  OrderStatusValue,
  SettlementStatusValue,
} from "@/modules/order/dispute-service";
import type { SettlementExecutionModeValue } from "@/modules/order/payment-gateway";
import type { DisputeDecisionType } from "@/shared/schemas/dispute";

const DECISION_CONFIG: Record<
  DisputeDecisionType,
  { label: string; variant: "default" | "destructive" }
> = {
  release_to_supplier: { label: "Pelepasan disetujui", variant: "default" },
  refund_to_requester: { label: "Refund disetujui", variant: "destructive" },
};

export const DisputeStatusBadge = ({
  decision,
}: {
  decision: DisputeDecisionType | null;
}) => {
  if (decision === null) {
    return <Badge variant="secondary">Menunggu keputusan</Badge>;
  }

  const { label, variant } = DECISION_CONFIG[decision];

  return <Badge variant={variant}>{label}</Badge>;
};

const SETTLEMENT_CONFIG: Record<
  SettlementStatusValue,
  {
    label: string;
    variant: "default" | "secondary" | "destructive" | "outline";
  }
> = {
  pending: { label: "Menunggu", variant: "outline" },
  processing: { label: "Diproses", variant: "secondary" },
  pending_compliance: { label: "Menunggu kepatuhan", variant: "secondary" },
  failed: { label: "Gagal", variant: "destructive" },
  rejected: { label: "Ditolak", variant: "destructive" },
  reversed: { label: "Dibatalkan provider", variant: "destructive" },
  manual_review: { label: "Perlu tinjauan manual", variant: "destructive" },
  succeeded: { label: "Berhasil", variant: "default" },
};

export const SettlementStatusBadge = ({
  status,
}: {
  status: SettlementStatusValue | null;
}) => {
  if (status === null) {
    return <Badge variant="outline">Belum dimulai</Badge>;
  }

  const { label, variant } = SETTLEMENT_CONFIG[status];

  return <Badge variant={variant}>{label}</Badge>;
};

export const SettlementExecutionModeBadge = ({
  mode,
}: {
  mode: SettlementExecutionModeValue | null;
}) => {
  if (mode === null) {
    return <Badge variant="outline">Belum dijalankan</Badge>;
  }

  if (mode === "simulation") {
    return <Badge variant="secondary">Simulasi sandbox</Badge>;
  }

  return <Badge variant="outline">Provider sandbox</Badge>;
};

const ORDER_STATUS_LABELS: Record<OrderStatusValue, string> = {
  pending_payment: "Menunggu pembayaran",
  paid: "Dibayar",
  completed: "Selesai",
  cancelled: "Dibatalkan",
  disputed: "Dilaporkan",
  refunded: "Dikembalikan",
};

export const OrderStatusBadge = ({ status }: { status: OrderStatusValue }) => (
  <Badge variant="outline">{ORDER_STATUS_LABELS[status]}</Badge>
);
