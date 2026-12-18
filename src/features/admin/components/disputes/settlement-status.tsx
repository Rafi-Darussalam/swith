import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type {
  OrderDisputeDetail,
  SettlementTypeValue,
} from "@/modules/order/dispute-service";

import { formatDateTime } from "../../lib/format";
import { SettlementStatusBadge } from "./dispute-status-badge";

const SETTLEMENT_TYPE_LABELS: Record<SettlementTypeValue, string> = {
  payout: "Pencairan ke Pemasok",
  refund: "Pengembalian ke Peminta",
};

export const SettlementStatus = ({
  detail,
}: {
  detail: OrderDisputeDetail;
}) => (
  <Card>
    <CardHeader>
      <CardTitle>Status settlement</CardTitle>
    </CardHeader>
    <CardContent>
      <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <dt className="text-muted-foreground text-xs">Jenis settlement</dt>
          <dd className="font-medium">
            {detail.settlementType === null
              ? "Belum ditentukan"
              : SETTLEMENT_TYPE_LABELS[detail.settlementType]}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground text-xs">Status settlement</dt>
          <dd className="mt-1">
            <SettlementStatusBadge status={detail.settlementStatus} />
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground text-xs">Waktu selesai</dt>
          <dd className="font-medium">
            {detail.settlementSettledAt === null
              ? "-"
              : formatDateTime(detail.settlementSettledAt)}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground text-xs">Referensi penyedia</dt>
          <dd className="font-mono text-xs break-all">
            {detail.settlementProviderReferenceId ?? "-"}
          </dd>
        </div>
        {detail.settlementLastErrorCode !== null && (
          <div className="sm:col-span-2">
            <dt className="text-muted-foreground text-xs">
              Kode kegagalan terakhir (percobaan {detail.settlementRetryCount}x)
            </dt>
            <dd className="text-destructive font-mono text-xs">
              {detail.settlementLastErrorCode}
            </dd>
          </div>
        )}
      </dl>
    </CardContent>
  </Card>
);
