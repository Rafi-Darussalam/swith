"use client";

import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Loader2,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { formatOrderRupiah } from "@/features/order/utils/order-ui-utils";
import { simulateSandboxCheckoutPaymentAction } from "@/modules/order/sandbox-actions";

interface SandboxCheckoutViewProps {
  orderId: string;
  orderCode: string;
  listingTitle: string;
  quantity: number;
  listingUnit: string;
  totalAmount: number;
  sessionRef: string | null;
}

export const SandboxCheckoutView = ({
  orderId,
  orderCode,
  listingTitle,
  quantity,
  listingUnit,
  totalAmount,
  sessionRef,
}: SandboxCheckoutViewProps) => {
  const [isBusy, setIsBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleOutcome = async (
    eventType: "payment.succeeded" | "payment.failed" | "payment.expired",
  ) => {
    if (isBusy) {
      return;
    }

    setIsBusy(true);
    setErrorMessage(null);

    try {
      const result = await simulateSandboxCheckoutPaymentAction({
        orderId,
        eventType,
        ...(sessionRef !== null ? { sessionRef } : {}),
      });

      if (!result.ok) {
        setErrorMessage(result.error.message);
        setIsBusy(false);

        return;
      }

      window.location.assign(result.data.redirectUrl);
    } catch {
      setErrorMessage(
        "Terjadi gangguan jaringan saat mengirim simulasi webhook sandbox.",
      );
      setIsBusy(false);
    }
  };

  return (
    <section className="mx-auto max-w-xl space-y-6">
      <div className="space-y-1">
        <span className="bg-warning text-warning-foreground inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium">
          <ShieldCheck className="size-3.5" aria-hidden="true" />
          Mode Sandbox Checkout
        </span>
        <h1 className="text-foreground text-2xl font-semibold tracking-tight">
          Simulasi Hosted Checkout
        </h1>
        <p className="text-muted-foreground text-sm">
          Halaman ini mensimulasikan hosted checkout Xendit pada lingkungan
          sandbox dan memproses webhook pembayaran nyata di backend.
        </p>
      </div>

      {errorMessage !== null ? (
        <Alert variant="destructive">
          <AlertCircle className="size-4" aria-hidden="true" />
          <AlertTitle>Simulasi gagal diproses</AlertTitle>
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      ) : null}

      <Card>
        <CardHeader className="border-border border-b pb-4">
          <CardTitle className="text-base">{listingTitle}</CardTitle>
          <p className="text-muted-foreground font-mono text-xs">{orderCode}</p>
        </CardHeader>
        <CardContent className="space-y-4 pt-4 text-sm">
          <div className="flex justify-between">
            <span className="text-muted-foreground">Kuantitas</span>
            <span className="numeric font-medium">
              {quantity} {listingUnit}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Total pembayaran</span>
            <span className="numeric text-base font-bold">
              {formatOrderRupiah(totalAmount)}
            </span>
          </div>
          {sessionRef !== null ? (
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">Referensi sesi</span>
              <span className="font-mono text-xs break-all">{sessionRef}</span>
            </div>
          ) : null}

          <Separator />

          <div className="flex flex-col gap-2.5">
            <Button
              type="button"
              disabled={isBusy}
              onClick={() => {
                void handleOutcome("payment.succeeded");
              }}
            >
              {isBusy ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="size-4" aria-hidden="true" />
              )}
              <span>Selesaikan Pembayaran (Sandbox)</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              disabled={isBusy}
              onClick={() => {
                void handleOutcome("payment.failed");
              }}
            >
              <XCircle className="size-4" aria-hidden="true" />
              <span>Simulasikan Pembayaran Gagal</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              disabled={isBusy}
              onClick={() => {
                void handleOutcome("payment.expired");
              }}
            >
              <Clock className="size-4" aria-hidden="true" />
              <span>Simulasikan Kedaluwarsa</span>
            </Button>

            <Link
              href={`/orders/${orderId}?payment=cancelled`}
              className={buttonVariants({ variant: "ghost" })}
            >
              Kembali ke Detail Pesanan
            </Link>
          </div>
        </CardContent>
      </Card>
    </section>
  );
};
