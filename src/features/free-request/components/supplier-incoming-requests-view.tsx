import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type {
  SupplierIncomingRequestItem,
  SupplierIncomingRequestStatus,
} from "@/modules/free-request/supplier-incoming-request-service";

const STATUS_LABELS: Record<SupplierIncomingRequestStatus, string> = {
  pending: "Menunggu",
  approved: "Disetujui",
  rejected: "Ditolak",
  cancelled: "Dibatalkan Peminta",
  expired: "Kedaluwarsa",
  cancelled_by_supplier: "Dibatalkan Pemasok",
};
const REQUESTER_TYPE_LABELS: Record<string, string> = {
  individu: "Individu",
  umkm: "UMKM",
  organisasi: "Organisasi",
};
const DATE_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Jakarta",
});

interface SupplierIncomingRequestsViewProps {
  listingTitle: string;
  requests: SupplierIncomingRequestItem[];
}

export const SupplierIncomingRequestsView = ({
  listingTitle,
  requests,
}: SupplierIncomingRequestsViewProps) => (
  <div className="space-y-6">
    <div className="space-y-2">
      <Link
        href="/supplier/listings"
        className="text-muted-foreground text-sm underline-offset-4 hover:underline"
      >
        Kembali ke postingan saya
      </Link>
      <div>
        <h1 className="text-lg font-semibold tracking-tight">Permintaan Masuk</h1>
        <p className="text-muted-foreground text-sm">{listingTitle}</p>
      </div>
    </div>

    {requests.length === 0 ? (
      <Card>
        <CardContent className="py-10 text-center">
          <h2 className="font-medium">Belum ada permintaan masuk</h2>
          <p className="text-muted-foreground mt-1 text-sm">
            Permintaan untuk postingan ini akan muncul di sini.
          </p>
        </CardContent>
      </Card>
    ) : (
      <ol className="space-y-3">
        {requests.map((request) => (
          <li key={request.id}>
            <Card>
              <CardHeader className="gap-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1">
                    <CardTitle>{request.requesterName}</CardTitle>
                    <CardDescription>
                      {REQUESTER_TYPE_LABELS[request.requesterType] ??
                        request.requesterType}{" "}
                      · {request.requesterDistrictName},{" "}
                      {request.requesterRegencyName}
                    </CardDescription>
                  </div>
                  <Badge variant="secondary">
                    {STATUS_LABELS[request.status]}
                  </Badge>
                </div>
                <Badge variant="outline" className="w-fit">
                  Peminta belum diverifikasi
                </Badge>
              </CardHeader>
              <CardContent className="gap-2">
                <p className="text-sm">
                  Jumlah:{" "}
                  <span className="font-semibold">
                    {request.quantity} {request.unit}
                  </span>
                </p>
                {request.note !== null && (
                  <p className="text-muted-foreground text-sm">
                    Catatan: {request.note}
                  </p>
                )}
                <p className="text-muted-foreground text-xs">
                  Diajukan {DATE_FORMATTER.format(new Date(request.submittedAt))}
                </p>
              </CardContent>
            </Card>
          </li>
        ))}
      </ol>
    )}
  </div>
);
