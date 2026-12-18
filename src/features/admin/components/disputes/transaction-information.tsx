import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type {
  OrderDisputeDetail,
  PaymentStatusValue,
} from "@/modules/order/dispute-service";

import { formatDateTime } from "../../lib/format";

const PAYMENT_STATUS_LABELS: Record<PaymentStatusValue, string> = {
  initiated: "Menunggu pembayaran",
  paid: "Lunas",
  failed: "Gagal",
  expired: "Kedaluwarsa",
  late_paid: "Terlambat dibayar",
};

export const TransactionInformation = ({
  detail,
}: {
  detail: OrderDisputeDetail;
}) => (
  <Card>
    <CardHeader>
      <CardTitle>Pihak & pembayaran</CardTitle>
    </CardHeader>
    <CardContent>
      <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <dt className="text-muted-foreground text-xs">Peminta</dt>
          <dd className="font-medium break-words">{detail.requesterName}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground text-xs">Pemasok</dt>
          <dd className="font-medium break-words">{detail.supplierName}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground text-xs">Status pembayaran</dt>
          <dd className="font-medium">
            {detail.paymentStatus === null
              ? "Belum tercatat"
              : PAYMENT_STATUS_LABELS[detail.paymentStatus]}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground text-xs">Waktu pembayaran</dt>
          <dd className="font-medium">
            {detail.paymentPaidAt === null
              ? "-"
              : formatDateTime(detail.paymentPaidAt)}
          </dd>
        </div>
      </dl>
    </CardContent>
  </Card>
);
