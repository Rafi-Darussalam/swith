"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  cancelOrderAction,
  confirmOrderReceiptAction,
  createOrderDisputeAction,
  initiateOrderPaymentAction,
} from "@/modules/order/actions";
import type { OrderDetailOutput } from "@/modules/order/order-schema";
import type { AppUserRole } from "@/shared/schemas/auth.schema";

import {
  formatRupiah,
  getDisputeDecisionLabel,
  OrderStatusBadge,
  SettlementStatusBadge,
} from "./order-status-badge";

const POLL_INTERVAL_MS = 5000;

interface OrderDetailViewProps {
  initialOrder: OrderDetailOutput;
  viewerRole: AppUserRole;
  isRequesterOwner: boolean;
}

export const OrderDetailView = ({
  initialOrder,
  viewerRole,
  isRequesterOwner,
}: OrderDetailViewProps) => {
  const router = useRouter();
  const [order, setOrder] = useState<OrderDetailOutput>(initialOrder);
  const [disputeReason, setDisputeReason] = useState("");
  const [showDisputeForm, setShowDisputeForm] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const shouldPoll =
    order.status === "pending_payment" ||
    order.settlement?.status === "processing";

  useEffect(() => {
    if (!shouldPoll) {
      return;
    }

    let isCancelled = false;

    const pollOrder = async () => {
      try {
        const response = await fetch(`/api/v1/orders/${order.id}`, {
          cache: "no-store",
        });

        if (!response.ok || isCancelled) {
          return;
        }

        const json = (await response.json()) as { data?: OrderDetailOutput };

        if (json.data !== undefined && !isCancelled) {
          setOrder(json.data);
        }
      } catch {
        // Ignore transient network failures during background polling.
      }
    };

    const timer = setInterval(() => {
      void pollOrder();
    }, POLL_INTERVAL_MS);

    return () => {
      isCancelled = true;
      clearInterval(timer);
    };
  }, [order.id, shouldPoll]);

  const handlePay = async () => {
    setIsBusy(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    const result = await initiateOrderPaymentAction({ orderId: order.id });

    setIsBusy(false);

    if (!result.ok) {
      setErrorMessage(result.error.message);

      return;
    }

    window.location.assign(result.data.checkoutUrl);
  };

  const handleCancel = async () => {
    setIsBusy(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    const result = await cancelOrderAction({ orderId: order.id });

    setIsBusy(false);

    if (!result.ok) {
      setErrorMessage(result.error.message);

      return;
    }

    setOrder((prev) => ({
      ...prev,
      status: "cancelled",
      cancelledAt: result.data.cancelledAt,
      counterpartyWhatsappUrl: null,
    }));
    setSuccessMessage("Pesanan berhasil dibatalkan dan stok dikembalikan.");
    router.refresh();
  };

  const handleConfirmReceipt = async () => {
    setIsBusy(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    const result = await confirmOrderReceiptAction({ orderId: order.id });

    setIsBusy(false);

    if (!result.ok) {
      setErrorMessage(result.error.message);

      return;
    }

    setOrder((prev) => ({
      ...prev,
      status: result.data.status,
      settlement: {
        settlementType: "payout",
        triggerSource: "manual_confirm",
        status: result.data.settlementStatus,
        retryCount: prev.settlement?.retryCount ?? 0,
        settledAt:
          result.data.settlementStatus === "succeeded"
            ? new Date().toISOString()
            : null,
      },
    }));
    setSuccessMessage(
      result.data.status === "completed"
        ? "Barang dikonfirmasi diterima dan dana telah dilepas ke Pemasok."
        : "Konfirmasi diterima. Pelepasan dana sedang diproses.",
    );
    router.refresh();
  };

  const handleSubmitDispute = async (event: React.FormEvent) => {
    event.preventDefault();
    setIsBusy(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    const result = await createOrderDisputeAction({
      orderId: order.id,
      reason: disputeReason,
    });

    setIsBusy(false);

    if (!result.ok) {
      setErrorMessage(result.error.message);

      return;
    }

    setOrder((prev) => ({
      ...prev,
      status: "disputed",
      autoConfirmAt: null,
      dispute: {
        id: result.data.id,
        reason: result.data.reason,
        decision: null,
        decisionNote: null,
        decidedAt: null,
        createdAt: result.data.createdAt,
      },
    }));
    setShowDisputeForm(false);
    setDisputeReason("");
    setSuccessMessage(
      "Laporan masalah berhasil dikirim. Dana ditahan hingga Admin mengambil keputusan.",
    );
    router.refresh();
  };

  const canPayOrCancel = isRequesterOwner && order.status === "pending_payment";
  const canConfirmReceipt = isRequesterOwner && order.status === "paid";
  const canReportDispute =
    isRequesterOwner &&
    order.status === "paid" &&
    order.settlement === null &&
    order.dispute === null;

  const backHref =
    viewerRole === "pemasok"
      ? "/supplier/orders"
      : viewerRole === "admin"
        ? "/admin/disputes"
        : "/orders";

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href={backHref}
            className="text-muted-foreground text-xs hover:underline"
          >
            &larr; Kembali ke daftar
          </Link>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">
            Detail Pesanan {order.orderCode}
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <OrderStatusBadge status={order.status} />
          {order.settlement !== null ? (
            <SettlementStatusBadge status={order.settlement.status} />
          ) : null}
        </div>
      </div>

      {errorMessage !== null ? (
        <Alert variant="destructive">
          <AlertTitle>Gagal memproses permintaan</AlertTitle>
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      ) : null}

      {successMessage !== null ? (
        <Alert>
          <AlertTitle>Berhasil</AlertTitle>
          <AlertDescription>{successMessage}</AlertDescription>
        </Alert>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>{order.listingTitleSnapshot}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 text-sm sm:grid-cols-2">
          <div>
            <p className="text-muted-foreground text-xs">Jumlah</p>
            <p className="font-medium">
              {order.quantity} {order.listingUnitSnapshot}
            </p>
          </div>
          <div>
            <p className="text-muted-foreground text-xs">Harga Satuan</p>
            <p className="font-medium">
              {formatRupiah(order.unitPriceSnapshot)}
            </p>
          </div>
          <div>
            <p className="text-muted-foreground text-xs">Total Pembayaran</p>
            <p className="text-base font-semibold">
              {formatRupiah(order.totalAmount)}
            </p>
          </div>
          <div>
            <p className="text-muted-foreground text-xs">Peminta</p>
            <p className="font-medium">{order.requesterNameSnapshot}</p>
            <p className="text-muted-foreground text-xs">
              {order.requesterTypeSnapshot} &bull;{" "}
              {order.requesterDistrictNameSnapshot},{" "}
              {order.requesterRegencyNameSnapshot}
            </p>
          </div>
          {order.supplierBusinessName !== null ? (
            <div>
              <p className="text-muted-foreground text-xs">Pemasok</p>
              <p className="font-medium">{order.supplierBusinessName}</p>
            </div>
          ) : null}
          {order.cancelReason !== null ? (
            <div className="sm:col-span-2">
              <p className="text-muted-foreground text-xs">Alasan Pembatalan</p>
              <p>{order.cancelReason}</p>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {order.counterpartyWhatsappUrl !== null ? (
        <Card>
          <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4">
            <div className="text-sm">
              <p className="font-medium">Koordinasi Pengambilan Barang</p>
              <p className="text-muted-foreground text-xs">
                Hubungi pihak terkait melalui WhatsApp untuk mengatur waktu dan
                lokasi pengambilan.
              </p>
            </div>
            <a
              href={order.counterpartyWhatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Button size="sm">Hubungi via WhatsApp</Button>
            </a>
          </CardContent>
        </Card>
      ) : null}

      {canPayOrCancel ? (
        <div className="flex flex-wrap gap-3">
          <Button
            disabled={isBusy}
            onClick={() => {
              void handlePay();
            }}
          >
            Bayar Sekarang
          </Button>
          <Button
            disabled={isBusy}
            variant="outline"
            onClick={() => {
              void handleCancel();
            }}
          >
            Batalkan Pesanan
          </Button>
        </div>
      ) : null}

      {canConfirmReceipt ? (
        <div className="flex flex-wrap gap-3">
          <Button
            disabled={isBusy}
            onClick={() => {
              void handleConfirmReceipt();
            }}
          >
            Konfirmasi Barang Diterima
          </Button>
          {canReportDispute ? (
            <Button
              disabled={isBusy}
              variant="destructive"
              onClick={() => {
                setShowDisputeForm((prev) => !prev);
              }}
            >
              Laporkan Masalah
            </Button>
          ) : null}
        </div>
      ) : null}

      {showDisputeForm && canReportDispute ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Laporkan Masalah Pesanan
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form
              className="space-y-4"
              onSubmit={(event) => {
                void handleSubmitDispute(event);
              }}
            >
              <div className="space-y-2">
                <Label htmlFor="dispute-reason">
                  Alasan Laporan (10–500 karakter)
                </Label>
                <Textarea
                  id="dispute-reason"
                  minLength={10}
                  maxLength={500}
                  required
                  value={disputeReason}
                  onChange={(event) => {
                    setDisputeReason(event.target.value);
                  }}
                  placeholder="Jelaskan ketidaksesuaian barang yang Anda terima..."
                />
              </div>
              <div className="flex gap-2">
                <Button disabled={isBusy} type="submit" variant="destructive">
                  Kirim Laporan
                </Button>
                <Button
                  disabled={isBusy}
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setShowDisputeForm(false);
                  }}
                >
                  Batal
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {order.dispute !== null ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Laporan Masalah</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div>
              <p className="text-muted-foreground text-xs">Alasan Peminta</p>
              <p>{order.dispute.reason}</p>
            </div>
            {order.dispute.decision !== null ? (
              <div className="bg-muted/50 rounded-md p-3">
                <p className="font-medium">
                  Keputusan Admin:{" "}
                  {getDisputeDecisionLabel(order.dispute.decision)}
                </p>
                {order.dispute.decisionNote !== null ? (
                  <p className="text-muted-foreground mt-1">
                    {order.dispute.decisionNote}
                  </p>
                ) : null}
              </div>
            ) : (
              <p className="text-muted-foreground text-xs">
                Menunggu keputusan Admin.
              </p>
            )}
          </CardContent>
        </Card>
      ) : null}
    </section>
  );
};
