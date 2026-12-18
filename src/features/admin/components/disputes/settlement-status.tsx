import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type {
  OrderDisputeDetail,
  SettlementTypeValue,
} from "@/modules/order/dispute-service";

import { formatDateTime } from "../../lib/format";
import {
  SettlementExecutionModeBadge,
  SettlementStatusBadge,
} from "./dispute-status-badge";
import { SettlementRetryDialog } from "./settlement-retry-dialog";

const SETTLEMENT_TYPE_LABELS: Record<SettlementTypeValue, string> = {
  payout: "Pencairan ke Pemasok",
  refund: "Pengembalian ke Peminta",
};

const SAFE_ERROR_MESSAGES: Record<string, string> = {
  GATEWAY_TIMEOUT:
    "Penyedia pembayaran tidak merespons tepat waktu. Lakukan rekonsiliasi status sebelum mengirim ulang.",
  GATEWAY_UNCERTAIN:
    "Respons penyedia pembayaran tidak dapat dipastikan. Lakukan rekonsiliasi status terlebih dahulu.",
  GATEWAY_NETWORK_UNCERTAIN:
    "Koneksi ke penyedia pembayaran terputus. Status perlu direkonsiliasi.",
  PROVIDER_PROCESSING:
    "Penyedia pembayaran masih memproses transaksi settlement.",
  PROVIDER_SETTLEMENT_FAILED:
    "Penyedia pembayaran menolak atau menggagalkan settlement.",
  SETTLEMENT_FAILED: "Proses settlement gagal dan perlu tindak lanjut Admin.",
  MOCK_SIMULATED_FAILURE:
    "Kegagalan simulasi pada mode uji untuk memverifikasi alur retry.",
};

const getSafeErrorDescription = (code: string) =>
  SAFE_ERROR_MESSAGES[code] ??
  "Settlement belum selesai diproses. Periksa kode kegagalan dan lakukan tindak lanjut.";

export const SettlementStatus = ({
  detail,
}: {
  detail: OrderDisputeDetail;
}) => {
  const showRetryAction =
    detail.settlementCanRetry &&
    detail.settlementType !== null &&
    detail.settlementStatus !== null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Status settlement</CardTitle>
        {showRetryAction &&
          detail.settlementType !== null &&
          detail.settlementStatus !== null && (
            <CardAction>
              <SettlementRetryDialog
                disputeId={detail.disputeId}
                settlementStatus={detail.settlementStatus}
                settlementType={detail.settlementType}
              />
            </CardAction>
          )}
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {detail.settlementExecutionMode === "simulation" && (
          <Alert>
            <AlertTitle>Mode simulasi sandbox</AlertTitle>
            <AlertDescription>
              Settlement ini diproses menggunakan mode simulasi sandbox teraudit
              sesuai ADR-004 dan bukan konfirmasi transaksi live penyedia
              pembayaran.
            </AlertDescription>
          </Alert>
        )}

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
            <dt className="text-muted-foreground text-xs">Mode eksekusi</dt>
            <dd className="mt-1">
              <SettlementExecutionModeBadge
                mode={detail.settlementExecutionMode}
              />
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground text-xs">Riwayat percobaan</dt>
            <dd className="font-medium tabular-nums">
              {detail.settlementStatus === null
                ? "-"
                : `${detail.settlementRetryCount} percobaan ulang`}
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
            <dt className="text-muted-foreground text-xs">
              Referensi penyedia
            </dt>
            <dd className="font-mono text-xs break-all">
              {detail.settlementProviderReferenceId ?? "-"}
            </dd>
          </div>
          {detail.settlementLastErrorCode !== null && (
            <div className="sm:col-span-2">
              <dt className="text-muted-foreground text-xs">
                Informasi kegagalan terakhir
              </dt>
              <dd className="mt-1 flex flex-col gap-1">
                <span className="text-destructive text-sm">
                  {getSafeErrorDescription(detail.settlementLastErrorCode)}
                </span>
                <span className="text-muted-foreground font-mono text-xs">
                  Kode: {detail.settlementLastErrorCode}
                </span>
              </dd>
            </div>
          )}
        </dl>
      </CardContent>
    </Card>
  );
};
