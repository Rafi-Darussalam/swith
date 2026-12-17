"use client";

import { useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  ExternalLink,
  Info,
  Loader2,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { ReceiptConfirmationDialog } from "@/features/order/components/confirmation/receipt-confirmation-dialog";
import {
  useCancelOrder,
  useConfirmOrderReceipt,
  useInitiateOrderPayment,
  useOrderDetail,
} from "@/features/order/queries/hooks";
import { orderQueryKeys } from "@/features/order/queries/keys";
import {
  formatOrderDateTime,
  formatOrderRupiah,
  getOrderStatusSummaryText,
  getSettlementStatusSummaryText,
  shouldPollOrderDetail,
} from "@/features/order/utils/order-ui-utils";
import type { SettlementStatus } from "@/generated/prisma/enums";
import { createOrderDisputeAction } from "@/modules/order/actions";
import type { OrderDetailOutput } from "@/modules/order/order-schema";
import type { AppUserRole } from "@/shared/schemas/auth.schema";

import {
  getDisputeDecisionLabel,
  OrderStatusBadge,
  SettlementStatusBadge,
} from "./order-status-badge";

interface OrderDetailViewProps {
  initialOrder: OrderDetailOutput;
  viewerRole: AppUserRole;
  isRequesterOwner: boolean;
}

interface FeedbackBannerState {
  variant: "default" | "destructive";
  title: string;
  description: string;
}

const getConfirmationFeedback = (
  status: "completed" | "paid",
  settlementStatus: SettlementStatus,
): FeedbackBannerState => {
  if (settlementStatus === "succeeded" && status === "completed") {
    return {
      variant: "default",
      title: "Pesanan selesai",
      description:
        "Barang dikonfirmasi diterima dan pelepasan dana ke pemasok telah berhasil.",
    };
  }

  if (settlementStatus === "processing") {
    return {
      variant: "default",
      title: "Pelepasan dana sedang diproses",
      description:
        "Konfirmasi penerimaan dicatat. Pelepasan dana ke pemasok sedang diproses oleh penyedia pembayaran.",
    };
  }

  if (settlementStatus === "pending") {
    return {
      variant: "default",
      title: "Pelepasan dana menunggu antrean",
      description:
        "Konfirmasi penerimaan dicatat. Proses pelepasan dana masih menunggu pemrosesan.",
    };
  }

  if (settlementStatus === "pending_compliance") {
    return {
      variant: "default",
      title: "Menunggu pemeriksaan penyedia pembayaran",
      description:
        "Konfirmasi penerimaan dicatat. Pelepasan dana sedang menjalani pemeriksaan kepatuhan penyedia pembayaran.",
    };
  }

  return {
    variant: "destructive",
    title: "Pelepasan dana memerlukan tindak lanjut",
    description:
      "Konfirmasi penerimaan dicatat, namun proses settlement mengalami kendala atau memerlukan pemeriksaan manual. Status pesanan tetap tercatat sesuai data backend.",
  };
};

export const OrderDetailView = ({
  initialOrder,
  viewerRole,
  isRequesterOwner,
}: OrderDetailViewProps) => {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  const detailQuery = useOrderDetail(initialOrder.id, initialOrder);
  const order = detailQuery.data ?? initialOrder;

  const initiatePaymentMutation = useInitiateOrderPayment();
  const cancelOrderMutation = useCancelOrder(order.id);
  const confirmReceiptMutation = useConfirmOrderReceipt(order.id);

  const [disputeReason, setDisputeReason] = useState("");
  const [showDisputeForm, setShowDisputeForm] = useState(false);
  const [isSubmittingDispute, setIsSubmittingDispute] = useState(false);
  const [receiptDialogOpen, setReceiptDialogOpen] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackBannerState | null>(null);

  const paymentReturnParam = searchParams.get("payment");

  useEffect(() => {
    if (paymentReturnParam !== null) {
      void detailQuery.refetch();
    }
    // Refetch once on return from hosted checkout without resetting query object.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paymentReturnParam]);

  const isMutating =
    initiatePaymentMutation.isPending ||
    cancelOrderMutation.isPending ||
    confirmReceiptMutation.isPending ||
    isSubmittingDispute;

  const isPollingActive = shouldPollOrderDetail({
    status: order.status,
    settlementStatus: order.settlement?.status,
  });

  const handlePay = async () => {
    if (isMutating) {
      return;
    }

    setFeedback(null);

    try {
      const result = await initiatePaymentMutation.mutateAsync({
        orderId: order.id,
      });

      if (!result.ok) {
        setFeedback({
          variant: "destructive",
          title: "Pembayaran belum dapat dimulai",
          description: result.error.message,
        });

        return;
      }

      window.location.assign(result.data.checkoutUrl);
    } catch {
      setFeedback({
        variant: "destructive",
        title: "Gagal terhubung ke server",
        description:
          "Tidak dapat memulai sesi pembayaran. Periksa koneksi Anda lalu coba lagi.",
      });
    }
  };

  const handleCancel = async () => {
    if (isMutating) {
      return;
    }

    setFeedback(null);

    try {
      const result = await cancelOrderMutation.mutateAsync({
        orderId: order.id,
      });

      if (!result.ok) {
        setFeedback({
          variant: "destructive",
          title: "Gagal membatalkan pesanan",
          description: result.error.message,
        });

        return;
      }

      await detailQuery.refetch();
      setFeedback({
        variant: "default",
        title: "Pesanan dibatalkan",
        description: "Pesanan berhasil dibatalkan dan stok dikembalikan.",
      });
      router.refresh();
    } catch {
      setFeedback({
        variant: "destructive",
        title: "Gagal membatalkan pesanan",
        description:
          "Terjadi gangguan jaringan saat membatalkan pesanan. Silakan coba lagi.",
      });
    }
  };

  const handleConfirmReceipt = async () => {
    if (isMutating) {
      return;
    }

    setFeedback(null);

    try {
      const result = await confirmReceiptMutation.mutateAsync({
        orderId: order.id,
      });

      setReceiptDialogOpen(false);

      if (!result.ok) {
        setFeedback({
          variant: "destructive",
          title: "Gagal mengonfirmasi penerimaan",
          description: result.error.message,
        });

        return;
      }

      setFeedback(
        getConfirmationFeedback(
          result.data.status,
          result.data.settlementStatus,
        ),
      );
      await detailQuery.refetch();
      router.refresh();
    } catch {
      setReceiptDialogOpen(false);
      setFeedback({
        variant: "destructive",
        title: "Gagal mengonfirmasi penerimaan",
        description:
          "Terjadi gangguan jaringan saat mengirim konfirmasi. Silakan coba lagi.",
      });
    }
  };

  const handleSubmitDispute = async (event: React.FormEvent) => {
    event.preventDefault();

    if (isMutating) {
      return;
    }

    setIsSubmittingDispute(true);
    setFeedback(null);

    try {
      const result = await createOrderDisputeAction({
        orderId: order.id,
        reason: disputeReason,
      });

      if (!result.ok) {
        setFeedback({
          variant: "destructive",
          title: "Gagal mengirim laporan masalah",
          description: result.error.message,
        });

        return;
      }

      setShowDisputeForm(false);
      setDisputeReason("");
      setFeedback({
        variant: "default",
        title: "Laporan masalah dikirim",
        description:
          "Dana ditahan sementara hingga Admin menetapkan keputusan final.",
      });
      await queryClient.invalidateQueries({
        queryKey: orderQueryKeys.detail(order.id),
      });
      await detailQuery.refetch();
      router.refresh();
    } catch {
      setFeedback({
        variant: "destructive",
        title: "Gagal mengirim laporan masalah",
        description:
          "Terjadi gangguan jaringan saat mengirim laporan. Silakan coba lagi.",
      });
    } finally {
      setIsSubmittingDispute(false);
    }
  };

  const canPayOrCancel = isRequesterOwner && order.status === "pending_payment";
  const canConfirmReceipt = isRequesterOwner && order.status === "paid";
  const isPayoutInFlight =
    order.settlement?.status === "processing" ||
    order.settlement?.status === "pending_compliance" ||
    order.settlement?.status === "manual_review";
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

  const settlementSummary =
    order.settlement !== null
      ? getSettlementStatusSummaryText(
          order.settlement.status,
          order.settlement.settlementType,
        )
      : null;

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link
            href={backHref}
            className="text-muted-foreground text-xs hover:underline"
          >
            &larr; Kembali ke daftar
          </Link>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">
            Detail Pesanan{" "}
            <span className="font-mono text-xl sm:text-2xl">
              {order.orderCode}
            </span>
          </h1>
          <p className="text-muted-foreground mt-1 text-xs">
            {getOrderStatusSummaryText(order.status)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <OrderStatusBadge status={order.status} />
          {order.settlement !== null ? (
            <SettlementStatusBadge
              settlement={{
                type: order.settlement.settlementType,
                status: order.settlement.status,
                settledAt: order.settlement.settledAt,
              }}
            />
          ) : null}
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={detailQuery.isFetching}
            onClick={() => {
              void detailQuery.refetch();
            }}
          >
            <RefreshCw
              className={
                detailQuery.isFetching ? "size-3.5 animate-spin" : "size-3.5"
              }
              aria-hidden="true"
            />
            <span>Perbarui Status</span>
          </Button>
        </div>
      </div>

      {paymentReturnParam !== null ? (
        <Alert>
          <Info className="size-4" aria-hidden="true" />
          <AlertTitle>
            {paymentReturnParam === "cancelled"
              ? "Checkout belum diselesaikan"
              : "Kembali dari halaman pembayaran"}
          </AlertTitle>
          <AlertDescription>
            {detailQuery.isFetching
              ? "Memeriksa status pembayaran terbaru dari server..."
              : order.status === "paid" || order.status === "completed"
                ? "Status pembayaran telah terverifikasi oleh backend."
                : "Status pesanan ditampilkan berdasarkan verifikasi terbaru dari backend, bukan dari URL kembali."}
          </AlertDescription>
        </Alert>
      ) : null}

      {feedback !== null ? (
        <Alert variant={feedback.variant}>
          {feedback.variant === "destructive" ? (
            <AlertCircle className="size-4" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="size-4" aria-hidden="true" />
          )}
          <AlertTitle>{feedback.title}</AlertTitle>
          <AlertDescription>{feedback.description}</AlertDescription>
        </Alert>
      ) : null}

      {settlementSummary !== null ? (
        <Alert
          variant={
            settlementSummary.tone === "warning" ? "destructive" : "default"
          }
        >
          <ShieldCheck className="size-4" aria-hidden="true" />
          <AlertTitle>{settlementSummary.title}</AlertTitle>
          <AlertDescription>{settlementSummary.description}</AlertDescription>
        </Alert>
      ) : null}

      {isPollingActive ? (
        <div className="bg-muted/50 border-border text-muted-foreground flex items-center gap-2 rounded-lg border px-3.5 py-2.5 text-xs">
          <Clock className="size-3.5 shrink-0" aria-hidden="true" />
          <span>
            Sinkronisasi status otomatis aktif. Status akan diperbarui segera
            setelah penyedia pembayaran mengirim konfirmasi.
          </span>
        </div>
      ) : null}

      {/* Ringkasan Checkout & Rincian Pesanan */}
      <Card>
        <CardHeader className="border-border border-b pb-4">
          <CardTitle className="text-lg">
            {order.listingTitleSnapshot}
          </CardTitle>
          <p className="text-muted-foreground text-xs">
            Kode Pesanan:{" "}
            <span className="font-mono font-medium">{order.orderCode}</span>
          </p>
        </CardHeader>
        <CardContent className="space-y-4 pt-4 text-sm">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <p className="text-muted-foreground text-xs">Kuantitas</p>
              <p className="numeric font-medium">
                {order.quantity} {order.listingUnitSnapshot}
              </p>
            </div>
            <div>
              <p className="text-muted-foreground text-xs">Harga Satuan</p>
              <p className="numeric font-medium">
                {formatOrderRupiah(order.unitPriceSnapshot)} /{" "}
                {order.listingUnitSnapshot}
              </p>
            </div>
            <div>
              <p className="text-muted-foreground text-xs">Total Pembayaran</p>
              <p className="numeric text-base font-semibold">
                {formatOrderRupiah(order.totalAmount)}
              </p>
            </div>
            <div>
              <p className="text-muted-foreground text-xs">
                Batas Waktu Pembayaran
              </p>
              <p className="numeric font-medium">
                {formatOrderDateTime(order.paymentExpiresAt)}
              </p>
            </div>
          </div>

          <Separator />

          <div className="grid gap-4 sm:grid-cols-2">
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
          </div>

          <Separator />

          {/* Timeline Pesanan */}
          <div className="grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <p className="text-muted-foreground">Dibuat pada</p>
              <p className="numeric font-medium">
                {formatOrderDateTime(order.createdAt)}
              </p>
            </div>
            {order.paidAt !== null ? (
              <div>
                <p className="text-muted-foreground">
                  Pembayaran terkonfirmasi
                </p>
                <p className="numeric font-medium">
                  {formatOrderDateTime(order.paidAt)}
                </p>
              </div>
            ) : null}
            {order.autoConfirmAt !== null && order.status === "paid" ? (
              <div>
                <p className="text-muted-foreground">
                  Batas konfirmasi otomatis
                </p>
                <p className="numeric font-medium">
                  {formatOrderDateTime(order.autoConfirmAt)}
                </p>
              </div>
            ) : null}
            {order.completedAt !== null ? (
              <div>
                <p className="text-muted-foreground">Selesai pada</p>
                <p className="numeric font-medium">
                  {formatOrderDateTime(order.completedAt)}
                </p>
              </div>
            ) : null}
            {order.cancelledAt !== null ? (
              <div>
                <p className="text-muted-foreground">Dibatalkan pada</p>
                <p className="numeric font-medium">
                  {formatOrderDateTime(order.cancelledAt)}
                </p>
              </div>
            ) : null}
          </div>

          {order.cancelReason !== null ? (
            <div className="bg-muted/50 rounded-lg p-3 text-xs">
              <p className="text-muted-foreground font-medium">
                Alasan Pembatalan
              </p>
              <p className="mt-1">{order.cancelReason}</p>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {/* Ringkasan Checkout & Tombol Bayar */}
      {canPayOrCancel ? (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Ringkasan Pembayaran</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-muted-foreground text-xs leading-relaxed">
              Pembayaran dilakukan melalui hosted checkout Xendit dan dana akan
              ditahan aman di escrow hingga Anda mengonfirmasi penerimaan
              barang.
            </p>
            <div className="flex flex-wrap gap-3">
              <Button
                type="button"
                disabled={isMutating}
                onClick={() => {
                  void handlePay();
                }}
              >
                {initiatePaymentMutation.isPending ? (
                  <>
                    <Loader2
                      className="size-4 animate-spin"
                      aria-hidden="true"
                    />
                    <span>Membuat sesi pembayaran...</span>
                  </>
                ) : (
                  "Bayar Sekarang"
                )}
              </Button>
              <Button
                type="button"
                disabled={isMutating}
                variant="outline"
                onClick={() => {
                  void handleCancel();
                }}
              >
                {cancelOrderMutation.isPending ? (
                  <>
                    <Loader2
                      className="size-4 animate-spin"
                      aria-hidden="true"
                    />
                    <span>Membatalkan...</span>
                  </>
                ) : (
                  "Batalkan Pesanan"
                )}
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* Kontak WhatsApp */}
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
              className={buttonVariants({ size: "sm" })}
            >
              <span>Hubungi via WhatsApp</span>
              <ExternalLink className="size-3.5" aria-hidden="true" />
            </a>
          </CardContent>
        </Card>
      ) : null}

      {/* Konfirmasi Penerimaan Barang (US-403) */}
      {canConfirmReceipt ? (
        <Card>
          <CardContent className="flex flex-col gap-4 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1 text-sm">
              <p className="font-medium">Konfirmasi Penerimaan Barang</p>
              <p className="text-muted-foreground text-xs">
                {isPayoutInFlight
                  ? "Proses pelepasan dana sedang berjalan di penyedia pembayaran."
                  : "Jika barang sudah diterima dengan baik, konfirmasikan agar dana escrow dilepas ke pemasok."}
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <Button
                type="button"
                disabled={isMutating || isPayoutInFlight}
                onClick={() => {
                  setReceiptDialogOpen(true);
                }}
              >
                Konfirmasi Barang Diterima
              </Button>
              {canReportDispute ? (
                <Button
                  type="button"
                  disabled={isMutating}
                  variant="destructive"
                  onClick={() => {
                    setShowDisputeForm((prev) => !prev);
                  }}
                >
                  Laporkan Masalah
                </Button>
              ) : null}
            </div>
          </CardContent>
        </Card>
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
                <Button
                  disabled={isMutating}
                  type="submit"
                  variant="destructive"
                >
                  {isSubmittingDispute ? "Mengirim..." : "Kirim Laporan"}
                </Button>
                <Button
                  disabled={isMutating}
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

      {canConfirmReceipt ? (
        <ReceiptConfirmationDialog
          open={receiptDialogOpen}
          onOpenChange={setReceiptDialogOpen}
          orderCode={order.orderCode}
          listingTitle={order.listingTitleSnapshot}
          quantity={order.quantity}
          listingUnit={order.listingUnitSnapshot}
          isSubmitting={confirmReceiptMutation.isPending}
          onConfirm={() => {
            void handleConfirmReceipt();
          }}
        />
      ) : null}
    </section>
  );
};
