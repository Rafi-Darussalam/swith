"use client";

import {
  AlertCircle,
  ArrowLeft,
  Check,
  Clock,
  Inbox,
  Info,
  Loader2,
  MapPin,
  MessageCircle,
  Package,
  Undo2,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import {
  formatSubmittedAt,
  getApprovalBlockReason,
  getContactErrorMessage,
  getRejectionReasonError,
  getRequestFilterCounts,
  getRequesterTypeLabel,
  LISTING_STATUS_LABELS,
  LISTING_STATUS_VARIANTS,
  matchesRequestFilter,
  parseFreeRequestContactPayload,
  REJECTION_REASON_MAX_LENGTH,
  REQUEST_FILTERS,
  REQUEST_STATUS_BADGE_CLASSES,
  REQUEST_STATUS_LABELS,
  type FreeRequestContact,
  type RequestFilter,
  type SupplierFreeRequestListingSummary,
  type SupplierFreeRequestStatus,
} from "@/features/free-request/supplier-free-requests";
import { toApiClientError } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import {
  approveFreeRequestAction,
  cancelFreeRequestApprovalAction,
  rejectFreeRequestAction,
} from "@/modules/free-request/actions";
import type { SupplierFreeRequestListItem } from "@/modules/free-request";

interface SupplierFreeRequestsViewProps {
  listing: SupplierFreeRequestListingSummary;
  requests: SupplierFreeRequestListItem[];
}

type CardAction = "approve" | "reject" | "cancel";

const RequestStatusBadge = ({
  status,
}: {
  status: SupplierFreeRequestStatus;
}) => (
  <Badge
    variant="outline"
    className={cn("shrink-0", REQUEST_STATUS_BADGE_CLASSES[status])}
  >
    {REQUEST_STATUS_LABELS[status]}
  </Badge>
);

const SummaryCard = ({ label, count }: { label: string; count: number }) => (
  <div className="bg-card rounded-lg border p-3 sm:p-4">
    <p className="text-muted-foreground text-xs font-medium sm:text-sm">
      {label}
    </p>
    <p className="numeric mt-1 text-xl font-semibold sm:text-2xl">{count}</p>
  </div>
);

const getContactButtonLabel = (isLoading: boolean, hasError: boolean) => {
  if (isLoading) {
    return "Memuat kontak...";
  }

  if (hasError) {
    return "Coba buka kontak lagi";
  }

  return "Buka kontak";
};

interface SupplierRequestCardProps {
  listing: SupplierFreeRequestListingSummary;
  request: SupplierFreeRequestListItem;
}

const SupplierRequestCard = ({
  listing,
  request,
}: SupplierRequestCardProps) => {
  const router = useRouter();
  const [openAction, setOpenAction] = useState<CardAction | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");
  const [rejectionError, setRejectionError] = useState<string | null>(null);
  const [contact, setContact] = useState<FreeRequestContact | null>(null);
  const [contactError, setContactError] = useState<string | null>(null);
  const [isLoadingContact, setIsLoadingContact] = useState(false);
  const submittingRef = useRef(false);
  const contactLoadingRef = useRef(false);

  const isPending = request.status === "pending";
  const isApproved = request.status === "approved";
  const approvalBlockReason = getApprovalBlockReason(listing, request);

  const beginSubmitting = () => {
    if (submittingRef.current) {
      return false;
    }

    submittingRef.current = true;
    setIsSubmitting(true);
    return true;
  };

  const endSubmitting = () => {
    submittingRef.current = false;
    setIsSubmitting(false);
  };

  const closeRejectForm = () => {
    setOpenAction(null);
    setRejectionReason("");
    setRejectionError(null);
  };

  const handleApprove = async () => {
    if (!beginSubmitting()) {
      return;
    }

    try {
      const result = await approveFreeRequestAction({
        freeRequestId: request.id,
      });

      if (!result.ok) {
        toast.add({
          title: "Gagal menyetujui permintaan",
          description: result.error.message,
          type: "error",
        });
        router.refresh();
        return;
      }

      setOpenAction(null);
      toast.add({
        title: "Permintaan disetujui",
        description: `Permintaan dari ${request.requester.name} sebanyak ${request.quantity} ${request.unit} telah disetujui. Kontak Peminta sekarang dapat dibuka.`,
        type: "success",
      });
      router.refresh();
    } catch {
      toast.add({
        title: "Gagal menyetujui permintaan",
        description:
          "Terjadi kesalahan saat menghubungi server. Silakan coba lagi.",
        type: "error",
      });
    } finally {
      endSubmitting();
    }
  };

  const handleReject = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const reasonError = getRejectionReasonError(rejectionReason);
    setRejectionError(reasonError);

    if (reasonError !== null) {
      return;
    }

    if (!beginSubmitting()) {
      return;
    }

    try {
      const result = await rejectFreeRequestAction({
        freeRequestId: request.id,
        rejectionReason: rejectionReason.trim(),
      });

      if (!result.ok) {
        const fieldError = result.error.fieldErrors?.rejectionReason?.[0];

        if (fieldError !== undefined) {
          setRejectionError(fieldError);
        }

        toast.add({
          title: "Gagal menolak permintaan",
          description: result.error.message,
          type: "error",
        });
        router.refresh();
        return;
      }

      closeRejectForm();
      toast.add({
        title: "Permintaan ditolak",
        description: `Permintaan dari ${request.requester.name} telah ditolak.`,
        type: "success",
      });
      router.refresh();
    } catch {
      toast.add({
        title: "Gagal menolak permintaan",
        description:
          "Terjadi kesalahan saat menghubungi server. Silakan coba lagi.",
        type: "error",
      });
    } finally {
      endSubmitting();
    }
  };

  const handleCancelApproval = async () => {
    if (!beginSubmitting()) {
      return;
    }

    try {
      const result = await cancelFreeRequestApprovalAction({
        freeRequestId: request.id,
      });

      if (!result.ok) {
        if (
          result.error.code === "ALREADY_DECIDED" ||
          result.error.code === "INVALID_STATE_TRANSITION" ||
          result.error.code === "NOT_FOUND" ||
          result.error.code === "FORBIDDEN"
        ) {
          setContact(null);
          setContactError(null);
        }

        toast.add({
          title: "Gagal membatalkan persetujuan",
          description: result.error.message,
          type: "error",
        });
        router.refresh();
        return;
      }

      setContact(null);
      setContactError(null);
      setOpenAction(null);
      toast.add({
        title: "Persetujuan dibatalkan",
        description: `Stok ${request.quantity} ${request.unit} telah dikembalikan dan akses kontak ditutup.`,
        type: "success",
      });
      router.refresh();
    } catch {
      toast.add({
        title: "Gagal membatalkan persetujuan",
        description:
          "Terjadi kesalahan saat menghubungi server. Silakan coba lagi.",
        type: "error",
      });
    } finally {
      endSubmitting();
    }
  };

  const handleLoadContact = async () => {
    if (contactLoadingRef.current || submittingRef.current) {
      return;
    }

    contactLoadingRef.current = true;
    setIsLoadingContact(true);
    setContactError(null);

    try {
      const response = await fetch(
        `/api/v1/free-requests/${encodeURIComponent(request.id)}/contact`,
        {
          method: "GET",
          credentials: "same-origin",
          cache: "no-store",
        },
      );

      if (!response.ok) {
        throw await toApiClientError(response);
      }

      const payload: unknown = await response.json();
      setContact(parseFreeRequestContactPayload(payload));
    } catch (error) {
      setContactError(getContactErrorMessage(error));
    } finally {
      contactLoadingRef.current = false;
      setIsLoadingContact(false);
    }
  };

  const rejectionHelpId = `rejection-help-${request.id}`;
  const rejectionErrorId = `rejection-error-${request.id}`;
  const rejectionDescribedBy =
    rejectionError !== null
      ? `${rejectionHelpId} ${rejectionErrorId}`
      : rejectionHelpId;
  const approvalBlockId = `approval-block-${request.id}`;

  const renderPendingFooter = () => {
    if (openAction === "approve") {
      return (
        <div className="bg-muted/50 space-y-3 rounded-lg border p-3">
          <p className="text-sm font-medium">Setujui permintaan ini?</p>
          <p className="text-muted-foreground text-sm">
            Permintaan dari {request.requester.name} untuk {request.quantity}{" "}
            {request.unit} akan disetujui penuh. Sisa stok menjadi{" "}
            <span className="numeric text-foreground font-medium">
              {listing.stockQuantity - request.quantity} {listing.unit}
            </span>{" "}
            dan kontak Peminta akan dapat dibuka.
          </p>
          <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="ghost"
              className="min-h-10"
              disabled={isSubmitting}
              onClick={() => {
                setOpenAction(null);
              }}
            >
              Batal
            </Button>
            <Button
              type="button"
              className="min-h-10"
              disabled={isSubmitting}
              onClick={() => {
                void handleApprove();
              }}
            >
              {isSubmitting ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Check className="size-4" aria-hidden="true" />
              )}
              {isSubmitting ? "Menyetujui..." : "Ya, Setujui"}
            </Button>
          </div>
        </div>
      );
    }

    if (openAction === "reject") {
      return (
        <form onSubmit={handleReject} className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor={`rejection-reason-${request.id}`}>
              Alasan penolakan (opsional)
            </Label>
            <Textarea
              id={`rejection-reason-${request.id}`}
              value={rejectionReason}
              placeholder="Tuliskan alasan singkat bila perlu..."
              aria-invalid={rejectionError !== null}
              aria-describedby={rejectionDescribedBy}
              disabled={isSubmitting}
              onChange={(event) => {
                setRejectionReason(event.target.value);
                if (rejectionError !== null) {
                  setRejectionError(null);
                }
              }}
            />
            <div className="flex flex-col gap-1 sm:flex-row sm:justify-between">
              <p id={rejectionHelpId} className="text-muted-foreground text-xs">
                Opsional. Kosongkan atau isi 2–300 karakter.
              </p>
              <p className="numeric text-muted-foreground text-xs">
                {rejectionReason.trim().length}/{REJECTION_REASON_MAX_LENGTH}
              </p>
            </div>
            {rejectionError !== null ? (
              <p
                id={rejectionErrorId}
                role="alert"
                className="text-destructive text-sm"
              >
                {rejectionError}
              </p>
            ) : null}
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="ghost"
              className="min-h-10"
              disabled={isSubmitting}
              onClick={closeRejectForm}
            >
              Batal
            </Button>
            <Button
              type="submit"
              variant="destructive"
              className="min-h-10"
              disabled={isSubmitting}
            >
              {isSubmitting ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <X className="size-4" aria-hidden="true" />
              )}
              {isSubmitting ? "Menolak..." : "Kirim Penolakan"}
            </Button>
          </div>
        </form>
      );
    }

    return (
      <div className="space-y-3">
        {approvalBlockReason !== null ? (
          <p
            id={approvalBlockId}
            className="text-muted-foreground flex items-start gap-1.5 text-sm"
          >
            <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>{approvalBlockReason}</span>
          </p>
        ) : null}
        <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            className="min-h-10"
            disabled={isSubmitting || approvalBlockReason !== null}
            aria-describedby={
              approvalBlockReason !== null ? approvalBlockId : undefined
            }
            onClick={() => {
              closeRejectForm();
              setOpenAction("approve");
            }}
          >
            <Check className="size-4" aria-hidden="true" />
            Setujui
          </Button>
          <Button
            type="button"
            variant="outline"
            className="min-h-10"
            disabled={isSubmitting}
            onClick={() => {
              setRejectionReason("");
              setRejectionError(null);
              setOpenAction("reject");
            }}
          >
            <X className="size-4" aria-hidden="true" />
            Tolak
          </Button>
        </div>
      </div>
    );
  };

  const renderApprovedFooter = () => {
    const contactContent =
      contact !== null ? (
        <div className="bg-muted/40 space-y-1 rounded-lg border p-3">
          <p className="text-muted-foreground text-xs font-medium">
            Kontak Peminta
          </p>
          <p className="text-sm font-medium break-words">
            {contact.counterpartyName}
          </p>
          <p className="numeric text-muted-foreground text-sm">
            {contact.whatsappNumber}
          </p>
          <a
            href={contact.whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonVariants({
              size: "sm",
              className: "mt-2 min-h-10 w-full sm:w-auto",
            })}
          >
            <MessageCircle className="size-4" aria-hidden="true" />
            Hubungi via WhatsApp
          </a>
        </div>
      ) : (
        <div className="space-y-2">
          <Button
            type="button"
            variant="outline"
            className="min-h-10 w-full sm:w-auto"
            disabled={isLoadingContact || isSubmitting}
            onClick={() => {
              void handleLoadContact();
            }}
          >
            {isLoadingContact ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <MessageCircle className="size-4" aria-hidden="true" />
            )}
            {getContactButtonLabel(isLoadingContact, contactError !== null)}
          </Button>
          {contactError !== null ? (
            <Alert variant="destructive">
              <AlertCircle className="size-4" aria-hidden="true" />
              <AlertTitle>Kontak belum dapat dibuka</AlertTitle>
              <AlertDescription>{contactError}</AlertDescription>
            </Alert>
          ) : (
            <p className="text-muted-foreground text-xs">
              Kontak hanya dapat dibuka selama permintaan berstatus Disetujui.
            </p>
          )}
        </div>
      );

    if (openAction === "cancel") {
      return (
        <div className="bg-muted/50 space-y-3 rounded-lg border p-3">
          <p className="text-sm font-medium">Batalkan persetujuan?</p>
          <p className="text-muted-foreground text-sm">
            Stok sebanyak{" "}
            <span className="numeric text-foreground font-medium">
              {request.quantity} {request.unit}
            </span>{" "}
            akan dikembalikan ke postingan, dan akses kontak antara Anda dan
            Peminta akan ditutup.
          </p>
          <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="ghost"
              className="min-h-10"
              disabled={isSubmitting}
              onClick={() => {
                setOpenAction(null);
              }}
            >
              Kembali
            </Button>
            <Button
              type="button"
              variant="destructive"
              className="min-h-10"
              disabled={isSubmitting}
              onClick={() => {
                void handleCancelApproval();
              }}
            >
              {isSubmitting ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Undo2 className="size-4" aria-hidden="true" />
              )}
              {isSubmitting ? "Membatalkan..." : "Ya, Batalkan Persetujuan"}
            </Button>
          </div>
        </div>
      );
    }

    return (
      <div className="space-y-3">
        {contactContent}
        <Button
          type="button"
          variant="destructive"
          className="min-h-10 w-full sm:w-auto"
          disabled={isSubmitting || isLoadingContact}
          onClick={() => {
            setOpenAction("cancel");
          }}
        >
          <Undo2 className="size-4" aria-hidden="true" />
          Batalkan Persetujuan
        </Button>
      </div>
    );
  };

  return (
    <Card size="sm">
      <CardHeader className="gap-2">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <CardTitle className="text-base break-words">
              {request.requester.name}
            </CardTitle>
            <CardDescription className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>{getRequesterTypeLabel(request.requester.type)}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
                {request.requester.districtName},{" "}
                {request.requester.regencyName}
              </span>
            </CardDescription>
          </div>
          <RequestStatusBadge status={request.status} />
        </div>
        <div>
          <Badge variant="outline" className="text-muted-foreground">
            {request.requester.verificationLabel}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="gap-3">
        <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div>
            <dt className="text-muted-foreground text-xs font-medium">
              Jumlah diminta
            </dt>
            <dd className="numeric text-base font-semibold">
              {request.quantity} {request.unit}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground text-xs font-medium">
              Tanggal kirim
            </dt>
            <dd className="text-sm">
              {formatSubmittedAt(request.submittedAt)}
            </dd>
          </div>
        </dl>

        {request.note !== null && request.note.length > 0 ? (
          <div className="bg-muted/40 rounded-lg border p-3">
            <p className="text-muted-foreground text-xs font-medium">
              Catatan Peminta
            </p>
            <p className="mt-1 text-sm break-words whitespace-pre-line">
              {request.note}
            </p>
          </div>
        ) : null}
      </CardContent>

      {isPending || isApproved ? (
        <CardFooter className="flex flex-col items-stretch gap-3 border-t border-border/60">
          {isPending ? renderPendingFooter() : renderApprovedFooter()}
        </CardFooter>
      ) : null}
    </Card>
  );
};

export const SupplierFreeRequestsView = ({
  listing,
  requests,
}: SupplierFreeRequestsViewProps) => {
  const [activeFilter, setActiveFilter] = useState<RequestFilter>("all");
  const counts = getRequestFilterCounts(requests);
  const filteredRequests = requests.filter((request) =>
    matchesRequestFilter(request.status, activeFilter),
  );
  const hasNoRequests = requests.length === 0;
  const hasNoFilteredRequests = !hasNoRequests && filteredRequests.length === 0;

  return (
    <div className="space-y-6">
      <Link
        href="/supplier/listings"
        className={buttonVariants({
          variant: "ghost",
          size: "sm",
          className: "-ml-2.5 min-h-10",
        })}
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Kembali ke Postingan Saya
      </Link>

      <Card size="sm">
        <CardContent className="gap-3">
          <p className="text-muted-foreground text-sm font-medium">
            Permintaan barang gratis
          </p>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <h1 className="text-2xl leading-8 font-semibold tracking-tight break-words">
              {listing.title}
            </h1>
            <Badge
              variant={LISTING_STATUS_VARIANTS[listing.status]}
              className="shrink-0"
            >
              {LISTING_STATUS_LABELS[listing.status]}
            </Badge>
          </div>
          <p className="text-muted-foreground flex flex-wrap items-center gap-1.5 text-sm">
            <Package className="size-4 shrink-0" aria-hidden="true" />
            <span>Stok tersedia:</span>
            <span className="numeric text-foreground font-medium">
              {listing.stockQuantity} {listing.unit}
            </span>
          </p>
        </CardContent>
      </Card>

      <section
        aria-label="Ringkasan permintaan"
        className="grid grid-cols-3 gap-2 sm:gap-4"
      >
        <SummaryCard label="Menunggu" count={counts.pending} />
        <SummaryCard label="Disetujui" count={counts.approved} />
        <SummaryCard label="Riwayat" count={counts.history} />
      </section>

      <div className="space-y-3">
        <div
          role="group"
          aria-label="Filter status permintaan"
          className="flex flex-wrap gap-2"
        >
          {REQUEST_FILTERS.map((filter) => {
            const isActive = filter.value === activeFilter;

            return (
              <Button
                key={filter.value}
                type="button"
                size="sm"
                variant={isActive ? "default" : "outline"}
                aria-pressed={isActive}
                className="min-h-10"
                onClick={() => {
                  setActiveFilter(filter.value);
                }}
              >
                {filter.label}
                <span className="numeric text-xs opacity-80">
                  {counts[filter.value]}
                </span>
              </Button>
            );
          })}
        </div>

        {hasNoRequests ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-12 text-center">
              <div className="bg-muted mb-3 flex size-12 items-center justify-center rounded-full">
                <Inbox
                  className="text-muted-foreground size-6"
                  aria-hidden="true"
                />
              </div>
              <h2 className="text-base font-medium">
                Belum ada permintaan masuk
              </h2>
              <p className="text-muted-foreground mt-1 max-w-sm text-sm">
                Permintaan barang gratis dari Peminta untuk postingan ini akan
                muncul di sini.
              </p>
            </CardContent>
          </Card>
        ) : null}

        {hasNoFilteredRequests ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-12 text-center">
              <div className="bg-muted mb-3 flex size-12 items-center justify-center rounded-full">
                <Clock
                  className="text-muted-foreground size-6"
                  aria-hidden="true"
                />
              </div>
              <h2 className="text-base font-medium">
                Tidak ada permintaan untuk filter ini
              </h2>
              <p className="text-muted-foreground mt-1 max-w-sm text-sm">
                Pilih filter lain untuk melihat permintaan dengan status
                berbeda.
              </p>
              <Button
                type="button"
                variant="outline"
                className="mt-4 min-h-10"
                onClick={() => {
                  setActiveFilter("all");
                }}
              >
                Tampilkan semua
              </Button>
            </CardContent>
          </Card>
        ) : null}

        {!hasNoRequests && filteredRequests.length > 0 ? (
          <ul className="space-y-4">
            {filteredRequests.map((request) => (
              <li key={request.id}>
                <SupplierRequestCard listing={listing} request={request} />
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </div>
  );
};
