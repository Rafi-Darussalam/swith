import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { SupplierVerificationDetail } from "@/modules/profile/verification-service";

import { BUSINESS_TYPE_LABELS } from "../../lib/format";

export const SupplierInformation = ({
  detail,
}: {
  detail: SupplierVerificationDetail;
}) => {
  const rows = [
    { label: "Nama usaha", value: detail.businessName },
    { label: "Jenis usaha", value: BUSINESS_TYPE_LABELS[detail.businessType] },
    { label: "Kota/kabupaten", value: detail.regencyName },
    { label: "Kecamatan", value: detail.districtName },
    { label: "Nomor WhatsApp", value: detail.whatsappNumber },
  ];

  return (
    <Card>
      <CardHeader>
        <CardTitle>Informasi usaha</CardTitle>
      </CardHeader>
      <CardContent>
        <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {rows.map((row) => (
            <div key={row.label}>
              <dt className="text-muted-foreground text-xs">{row.label}</dt>
              <dd className="font-medium break-words">{row.value}</dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
};
