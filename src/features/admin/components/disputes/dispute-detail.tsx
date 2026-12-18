import { ArrowLeftIcon } from "lucide-react";
import Link from "next/link";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { OrderDisputeDetail } from "@/modules/order/dispute-service";

import { formatDateTime } from "../../lib/format";
import { DisputeDecisionDialog } from "./dispute-decision-dialog";
import { DisputeReason } from "./dispute-reason";
import {
  DisputeStatusBadge,
  OrderStatusBadge,
  SettlementStatusBadge,
} from "./dispute-status-badge";
import { OrderInformation } from "./order-information";
import { SettlementStatus } from "./settlement-status";
import { TransactionInformation } from "./transaction-information";

export const DisputeDetail = ({ detail }: { detail: OrderDisputeDetail }) => {
  const isOpen = detail.decision === null && detail.orderStatus === "disputed";

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-2">
          <Button
            className="-ml-2 self-start"
            nativeButton={false}
            render={<Link href="/admin/disputes" />}
            size="sm"
            variant="ghost"
          >
            <ArrowLeftIcon />
            Kembali ke daftar sengketa
          </Button>
          <h1 className="font-mono text-xl font-semibold">
            {detail.orderCode}
          </h1>
          <div className="text-muted-foreground flex flex-wrap items-center gap-2 text-sm">
            <OrderStatusBadge status={detail.orderStatus} />
            <DisputeStatusBadge decision={detail.decision} />
            {detail.settlementStatus !== null && (
              <SettlementStatusBadge status={detail.settlementStatus} />
            )}
          </div>
        </div>
        {isOpen && <DisputeDecisionDialog disputeId={detail.disputeId} />}
      </div>

      {detail.decision !== null && (
        <Alert>
          <AlertTitle>Sengketa sudah diputuskan</AlertTitle>
          <AlertDescription>
            {detail.decidedAt !== null &&
              `Diputuskan pada ${formatDateTime(detail.decidedAt)}`}
            {detail.decidedByAdminName !== null &&
              ` oleh ${detail.decidedByAdminName}`}
            . Keputusan bersifat final.
          </AlertDescription>
        </Alert>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <OrderInformation detail={detail} />
        <TransactionInformation detail={detail} />
        <DisputeReason detail={detail} />
        <SettlementStatus detail={detail} />
      </div>
    </div>
  );
};
