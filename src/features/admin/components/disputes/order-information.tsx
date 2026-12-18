import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { OrderDisputeDetail } from "@/modules/order/dispute-service";

import { formatCurrency } from "../../lib/format";

export const OrderInformation = ({
  detail,
}: {
  detail: OrderDisputeDetail;
}) => {
  const rows = [
    { label: "Kode pesanan", value: detail.orderCode },
    { label: "Judul barang", value: detail.listingTitle },
    { label: "Jumlah", value: `${detail.quantity} ${detail.listingUnit}` },
    { label: "Harga per satuan", value: formatCurrency(detail.unitPrice) },
    { label: "Total transaksi", value: formatCurrency(detail.totalAmount) },
  ];

  return (
    <Card>
      <CardHeader>
        <CardTitle>Informasi pesanan</CardTitle>
      </CardHeader>
      <CardContent>
        <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {rows.map((row) => (
            <div key={row.label}>
              <dt className="text-muted-foreground text-xs">{row.label}</dt>
              <dd className="font-medium break-words tabular-nums">
                {row.value}
              </dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
};
