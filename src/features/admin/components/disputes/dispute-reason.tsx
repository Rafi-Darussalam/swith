import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { OrderDisputeDetail } from "@/modules/order/dispute-service";

import { formatDateTime } from "../../lib/format";
import { DisputeStatusBadge } from "./dispute-status-badge";

export const DisputeReason = ({ detail }: { detail: OrderDisputeDetail }) => (
  <Card>
    <CardHeader>
      <CardTitle>Informasi laporan</CardTitle>
    </CardHeader>
    <CardContent className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <DisputeStatusBadge decision={detail.decision} />
        <span className="text-muted-foreground">
          Dilaporkan{" "}
          <time dateTime={detail.reportedAt}>
            {formatDateTime(detail.reportedAt)}
          </time>
        </span>
      </div>
      <div>
        <div className="text-muted-foreground text-xs">Alasan laporan</div>
        <p className="mt-1 text-sm whitespace-pre-line">{detail.reason}</p>
      </div>
      {detail.decisionNote !== null && (
        <div>
          <div className="text-muted-foreground text-xs">Catatan keputusan</div>
          <p className="mt-1 text-sm whitespace-pre-line">
            {detail.decisionNote}
          </p>
        </div>
      )}
    </CardContent>
  </Card>
);
