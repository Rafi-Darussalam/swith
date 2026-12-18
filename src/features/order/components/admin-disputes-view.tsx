"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type {
  DisputeDecision,
  OrderStatus,
  SettlementStatus,
} from "@/generated/prisma/enums";
import { decideOrderDisputeByOrderAction } from "@/modules/order/actions";

import {
  formatRupiah,
  getDisputeDecisionLabel,
  OrderStatusBadge,
  SettlementStatusBadge,
} from "./order-status-badge";

export interface AdminDisputeListItem {
  id: string;
  orderId: string;
  orderCode: string;
  orderStatus: OrderStatus;
  totalAmount: number;
  quantity: number;
  listingTitle: string;
  listingUnit: string;
  requesterName: string;
  reason: string;
  decision: DisputeDecision | null;
  decisionNote: string | null;
  decidedAt: string | null;
  createdAt: string;
  settlementStatus: SettlementStatus | null;
}

interface AdminDisputesViewProps {
  disputes: AdminDisputeListItem[];
}

export const AdminDisputesView = ({ disputes }: AdminDisputesViewProps) => {
  const router = useRouter();
  const [notesByOrderId, setNotesByOrderId] = useState<Record<string, string>>(
    {},
  );
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const handleDecision = async (orderId: string, decision: DisputeDecision) => {
    setBusyOrderId(orderId);
    setErrorMessage(null);
    setSuccessMessage(null);

    const note = notesByOrderId[orderId]?.trim();
    const result = await decideOrderDisputeByOrderAction({
      orderId,
      decision,
      ...(note !== undefined && note.length > 0 ? { decisionNote: note } : {}),
    });

    setBusyOrderId(null);

    if (!result.ok) {
      setErrorMessage(result.error.message);

      return;
    }

    setSuccessMessage(
      `Keputusan sengketa tersimpan (${getDisputeDecisionLabel(result.data.decision)}).`,
    );
    router.refresh();
  };

  return (
    <section className="space-y-6 p-4 md:p-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Daftar Sengketa Pesanan
        </h1>
        <p className="text-muted-foreground text-sm">
          Tinjau laporan masalah Peminta dan tetapkan keputusan final pelepasan
          atau pengembalian dana escrow.
        </p>
      </div>

      {errorMessage !== null ? (
        <Alert variant="destructive">
          <AlertTitle>Gagal memproses keputusan</AlertTitle>
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      ) : null}

      {successMessage !== null ? (
        <Alert>
          <AlertTitle>Keputusan Tersimpan</AlertTitle>
          <AlertDescription>{successMessage}</AlertDescription>
        </Alert>
      ) : null}

      {disputes.length === 0 ? (
        <Card>
          <CardContent className="text-muted-foreground py-10 text-center text-sm">
            Belum ada laporan sengketa pesanan.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4">
          {disputes.map((item) => {
            const isBusy = busyOrderId === item.orderId;

            return (
              <Card key={item.id}>
                <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 space-y-0">
                  <div>
                    <CardTitle className="text-base">
                      {item.orderCode} &mdash; {item.listingTitle}
                    </CardTitle>
                    <p className="text-muted-foreground text-xs">
                      Peminta: {item.requesterName} &bull; {item.quantity}{" "}
                      {item.listingUnit} &bull; {formatRupiah(item.totalAmount)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <OrderStatusBadge status={item.orderStatus} />
                    {item.settlementStatus !== null ? (
                      <SettlementStatusBadge status={item.settlementStatus} />
                    ) : null}
                  </div>
                </CardHeader>

                <CardContent className="space-y-4 text-sm">
                  <div>
                    <p className="text-muted-foreground text-xs">
                      Alasan Laporan
                    </p>
                    <p className="mt-1">{item.reason}</p>
                  </div>

                  {item.decision === null ? (
                    <div className="space-y-3 border-t pt-3">
                      <div className="space-y-1.5">
                        <Label htmlFor={`note-${item.orderId}`}>
                          Catatan Keputusan (opsional, maks. 500 karakter)
                        </Label>
                        <Textarea
                          id={`note-${item.orderId}`}
                          maxLength={500}
                          value={notesByOrderId[item.orderId] ?? ""}
                          onChange={(event) => {
                            const value = event.target.value;

                            setNotesByOrderId((prev) => ({
                              ...prev,
                              [item.orderId]: value,
                            }));
                          }}
                          placeholder="Tambahkan ringkasan alasan keputusan..."
                        />
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <Button
                          disabled={isBusy}
                          size="sm"
                          onClick={() => {
                            void handleDecision(
                              item.orderId,
                              "release_to_supplier",
                            );
                          }}
                        >
                          Lepas Dana ke Pemasok
                        </Button>
                        <Button
                          disabled={isBusy}
                          size="sm"
                          variant="destructive"
                          onClick={() => {
                            void handleDecision(
                              item.orderId,
                              "refund_to_requester",
                            );
                          }}
                        >
                          Kembalikan Dana ke Peminta
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="bg-muted/50 rounded-md p-3">
                      <p className="font-medium">
                        Keputusan Final:{" "}
                        {getDisputeDecisionLabel(item.decision)}
                      </p>
                      {item.decisionNote !== null ? (
                        <p className="text-muted-foreground mt-1">
                          {item.decisionNote}
                        </p>
                      ) : null}
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </section>
  );
};
