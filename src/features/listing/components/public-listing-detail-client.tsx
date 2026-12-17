"use client";

import {
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { z } from "zod";
import {
  CheckCircle2,
  Clock,
  Info,
  Loader2,
  Lock,
  MessageCircle,
} from "lucide-react";

import { Skeleton } from "@/components/skeleton";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { ApiClientError, toApiClientError } from "@/lib/api-client";
import type { ActionErrorPayload } from "@/lib/errors";
import type { PublicListingDetail } from "@/features/listing/public-listing-detail";
import {
  listingKeys,
  viewerKeys,
} from "@/features/listing/public-listing-keys";
import {
  ErrorAlert,
  ListingGallery,
  ListingMetadata,
  ListingSummary,
  PriceSummary,
  QuantitySelector,
  RequestNoteField,
  RequestStatusBadge,
  SupplierSummary,
  type RequestStatus,
} from "@/app/etalase/listings/detail/_components/listing-detail-demo";
import {
  createFreeRequestAction,
  createOrderAction,
} from "@/modules/listing/transaction-actions";

const viewerResponseSchema = z.object({
  data: z.object({
    role: z.enum(["pemasok", "peminta", "admin"]),
    isProfileComplete: z.boolean().nullable(),
  }),
});

const requestStatusResponseSchema = z.strictObject({
  data: z.strictObject({
    hasActiveRequest: z.boolean(),
    requestId: z.string().nullable(),
    status: z
      .enum([
        "pending",
        "approved",
        "rejected",
        "cancelled",
        "expired",
        "cancelled_by_supplier",
      ])
      .nullable(),
    requestedQuantity: z.number().int().nullable(),
    cooldownEndsAt: z.string().nullable(),
  }),
});

const contactResponseSchema = z.strictObject({
  data: z.strictObject({
    whatsappUrl: z.url().refine((value) => value.startsWith("https://wa.me/")),
  }),
});

type Viewer = {
  role: "guest" | "pemasok" | "peminta" | "admin";
  isProfileComplete: boolean;
};

type RequestStatusCode =
  | "pending"
  | "approved"
  | "rejected"
  | "cancelled"
  | "expired"
  | "cancelled_by_supplier";

const REQUEST_STATUS_LABELS: Record<RequestStatusCode, RequestStatus> = {
  pending: "Menunggu",
  approved: "Disetujui",
  rejected: "Ditolak",
  cancelled: "Dibatalkan",
  expired: "Kedaluwarsa",
  cancelled_by_supplier: "Dibatalkan Pemasok",
};

const REQUEST_STATUS_DESCRIPTIONS: Record<RequestStatusCode, string> = {
  pending:
    "Permintaan sedang menunggu keputusan Pemasok. Stok belum berkurang.",
  approved:
    "Permintaan disetujui. Kontak Pemasok dapat diambil untuk mengatur pengambilan barang.",
  rejected:
    "Permintaan ditolak oleh Pemasok. Kamu dapat mengajukan permintaan baru.",
  cancelled:
    "Permintaan dibatalkan. Pengajuan ulang untuk barang ini mengikuti masa tunggu.",
  expired:
    "Permintaan kedaluwarsa sebelum diproses. Kamu dapat mengajukan permintaan baru.",
  cancelled_by_supplier:
    "Persetujuan dibatalkan oleh Pemasok. Kontak tidak lagi tersedia.",
};

const CATEGORY_LABELS: Record<string, string> = {
  bahan_sisa_produksi: "Bahan Sisa Produksi",
  barang_berlebih: "Barang Berlebih",
  barang_bekas_layak_pakai: "Barang Bekas Layak Pakai",
};

const BUSINESS_TYPE_LABELS: Record<string, string> = {
  pabrik: "Pabrik",
  toko: "Toko",
  bengkel: "Bengkel",
  lainnya: "Lainnya",
};

const parseResponse = async <T,>(
  response: Response,
  schema: z.ZodType<T>,
): Promise<T> => {
  if (!response.ok) {
    throw await toApiClientError(response);
  }

  const payload: unknown = await response.json();
  const parsed = schema.safeParse(payload);

  if (!parsed.success) {
    throw new ApiClientError(
      "Respons server tidak sesuai dengan kontrak yang diharapkan.",
      response.status,
      "INVALID_RESPONSE",
    );
  }

  return parsed.data;
};

const fetchViewer = async (): Promise<Viewer> => {
  const response = await fetch("/api/v1/me", {
    credentials: "same-origin",
    cache: "no-store",
  });

  if (response.status === 401) {
    return { role: "guest", isProfileComplete: false };
  }

  const payload = await parseResponse(response, viewerResponseSchema);
  return {
    role: payload.data.role,
    isProfileComplete: payload.data.isProfileComplete === true,
  };
};

const fetchMyRequestStatus = async (listingId: string) => {
  const response = await fetch(
    "/api/v1/listings/" + encodeURIComponent(listingId) + "/my-request-status",
    {
      credentials: "same-origin",
      cache: "no-store",
    },
  );

  return await parseResponse(response, requestStatusResponseSchema);
};

const fetchRequestContact = async (requestId: string) => {
  const response = await fetch(
    "/api/v1/free-requests/" + encodeURIComponent(requestId) + "/contact",
    {
      credentials: "same-origin",
      cache: "no-store",
    },
  );

  return await parseResponse(response, contactResponseSchema);
};

const validateQuantity = (input: string, stock: number) => {
  if (!/^\d+$/u.test(input)) {
    return { value: null, error: "Masukkan jumlah berupa bilangan bulat positif." };
  }

  const value = Number(input);
  if (!Number.isSafeInteger(value) || value < 1) {
    return { value: null, error: "Jumlah minimal 1." };
  }

  if (value > stock) {
    return { value: null, error: "Jumlah melebihi stok yang tersedia." };
  }

  return { value, error: null };
};

const actionErrorMessage = (error: ActionErrorPayload) => {
  if (error.code === "QUOTA_EXCEEDED") {
    return "Batas transaksi aktif telah tercapai. Periksa transaksi yang masih berjalan.";
  }
  if (error.code === "RATE_LIMITED") {
    return "Terlalu banyak pengajuan. Coba lagi setelah beberapa saat.";
  }
  if (error.code === "COOLDOWN_ACTIVE") {
    return "Masa tunggu pengajuan ulang masih aktif.";
  }
  if (error.code === "STOCK_INSUFFICIENT") {
    return "Stok terbaru tidak mencukupi. Data barang telah dimuat ulang.";
  }
  if (error.code === "PRICE_CHANGED") {
    return "Harga barang berubah. Periksa harga terbaru sebelum melanjutkan.";
  }
  return error.message;
};

export const PublicListingDetailClient = ({
  listing,
}: {
  listing: PublicListingDetail;
}) => {
  const router = useRouter();
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const [quantity, setQuantity] = useState("1");
  const [quantityError, setQuantityError] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [noteError, setNoteError] = useState<string | null>(null);
  const [orderError, setOrderError] = useState<ActionErrorPayload | null>(null);
  const [requestError, setRequestError] =
    useState<ActionErrorPayload | null>(null);
  const [priceOverride, setPriceOverride] = useState<
    number | null | undefined
  >(undefined);
  const latestUnitPrice =
    priceOverride === undefined ? listing.pricePerUnit : priceOverride;
  const [contactRequested, setContactRequested] = useState(false);
  const [createdOrderCode, setCreatedOrderCode] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState<number | null>(null);

  const viewerQuery = useQuery({
    queryKey: viewerKeys.me,
    queryFn: fetchViewer,
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });

  const viewer = viewerQuery.data;
  const requestStatusEnabled =
    listing.listingType === "free" && viewer?.role === "peminta";

  const requestStatusQuery = useQuery({
    queryKey: listingKeys.myRequestStatus(listing.id),
    queryFn: () => fetchMyRequestStatus(listing.id),
    enabled: requestStatusEnabled,
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });

  const requestId = requestStatusQuery.data?.data.requestId ?? null;
  const requestStatus = requestStatusQuery.data?.data.status ?? null;
  const contactQuery = useQuery({
    queryKey: listingKeys.requestContact(requestId ?? "none"),
    queryFn: () => fetchRequestContact(requestId ?? ""),
    enabled:
      contactRequested &&
      requestStatus === "approved" &&
      requestId !== null,
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });

  const orderMutation = useMutation({
    mutationFn: createOrderAction,
  });
  const freeRequestMutation = useMutation({
    mutationFn: createFreeRequestAction,
  });


  const redirectForAccess = () => {
    if (viewer === undefined) {
      return false;
    }

    if (viewer.role === "guest") {
      router.push("/login?callbackUrl=" + encodeURIComponent(pathname));
      return false;
    }

    if (viewer.role === "peminta" && !viewer.isProfileComplete) {
      router.push("/profile");
      return false;
    }

    if (viewer.role !== "peminta") {
      setOrderError({
        code: "FORBIDDEN",
        message: "Hanya Peminta dengan profil lengkap yang dapat bertransaksi.",
      });
      setRequestError({
        code: "FORBIDDEN",
        message: "Hanya Peminta dengan profil lengkap yang dapat bertransaksi.",
      });
      return false;
    }

    return true;
  };

  const handleOrderSubmit = async () => {
    setOrderError(null);
    const checked = validateQuantity(quantity, listing.stockQuantity);
    setQuantityError(checked.error);

    if (checked.value === null || latestUnitPrice === null) {
      return;
    }

    if (!redirectForAccess()) {
      return;
    }

    let result: Awaited<ReturnType<typeof createOrderAction>>;
    try {
      result = await orderMutation.mutateAsync({
        listingId: listing.id,
        quantity: checked.value,
        expectedUnitPrice: latestUnitPrice,
      });
    } catch {
      setOrderError({
        code: "INTERNAL_ERROR",
        message: "Pesanan belum dapat diproses karena gangguan jaringan. Coba lagi.",
      });
      return;
    }

    if (!result.ok) {
      const error = result.error;
      if (error.code === "UNAUTHENTICATED") {
        router.push("/login?callbackUrl=" + encodeURIComponent(pathname));
        return;
      }
      if (error.code === "PROFILE_INCOMPLETE") {
        router.push("/profile");
        return;
      }
      if (error.code === "PRICE_CHANGED") {
        const currentPrice = error.details?.currentUnitPrice;
        if (typeof currentPrice === "number") {
          setPriceOverride(currentPrice);
        }
      }
      if (error.code === "STOCK_INSUFFICIENT") {
        router.refresh();
      }
      setOrderError(error);
      return;
    }

    setCreatedOrderCode(result.data.orderCode);
    toast.add({
      title: "Pesanan berhasil dibuat",
      description:
        "Pesanan " +
        result.data.orderCode +
        " berstatus Menunggu pembayaran. Pembayaran belum dimulai.",
      type: "success",
    });
    setOrderError(null);
    await queryClient.invalidateQueries({
      queryKey: listingKeys.all,
    });
    if (result.data.remainingStock > 0) {
      router.refresh();
    }
  };

  const handleFreeRequestSubmit = async (
    event: FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();
    setRequestError(null);

    const checked = validateQuantity(quantity, listing.stockQuantity);
    const trimmedNote = note.trim();
    const nextNoteError =
      trimmedNote.length > 0 && trimmedNote.length < 2
        ? "Catatan minimal 2 karakter."
        : trimmedNote.length > 300
          ? "Catatan maksimal 300 karakter."
          : null;

    setQuantityError(checked.error);
    setNoteError(nextNoteError);

    if (checked.value === null || nextNoteError !== null) {
      return;
    }

    if (!redirectForAccess()) {
      return;
    }

    let result: Awaited<ReturnType<typeof createFreeRequestAction>>;
    try {
      result = await freeRequestMutation.mutateAsync({
        listingId: listing.id,
        quantity: checked.value,
        note: trimmedNote.length > 0 ? trimmedNote : undefined,
      });
    } catch {
      setRequestError({
        code: "INTERNAL_ERROR",
        message: "Permintaan belum terkirim karena gangguan jaringan. Coba lagi.",
      });
      return;
    }

    if (!result.ok) {
      const error = result.error;
      if (error.code === "UNAUTHENTICATED") {
        router.push("/login?callbackUrl=" + encodeURIComponent(pathname));
        return;
      }
      if (error.code === "PROFILE_INCOMPLETE") {
        router.push("/profile");
        return;
      }
      if (error.code === "STOCK_INSUFFICIENT") {
        router.refresh();
      }
      setRequestError(error);
      if (error.code === "QUOTA_EXCEEDED") {
        await queryClient.invalidateQueries({
          queryKey: listingKeys.myRequestStatus(listing.id),
        });
      }
      return;
    }

    setQuantity("1");
    setNote("");
    setQuantityError(null);
    setNoteError(null);
    setRequestError(null);
    setContactRequested(false);
    toast.add({
      title: "Permintaan berhasil dikirim",
      description:
        "Status permintaan Menunggu keputusan Pemasok. Stok belum berkurang.",
      type: "success",
    });
    await queryClient.invalidateQueries({
      queryKey: listingKeys.myRequestStatus(listing.id),
    });
  };

  const displayCategory = CATEGORY_LABELS[listing.category] ?? listing.category;
  const supplierBusinessType =
    BUSINESS_TYPE_LABELS[listing.supplier.businessType] ??
    listing.supplier.businessType;
  const orderErrorIsPriceChanged = orderError?.code === "PRICE_CHANGED";
  const orderErrorTitle = orderErrorIsPriceChanged
    ? "Harga berubah"
    : orderError?.code === "STOCK_INSUFFICIENT"
      ? "Stok tidak mencukupi"
      : orderError?.code === "QUOTA_EXCEEDED"
        ? "Batas pesanan tercapai"
        : "Pesanan belum dapat dibuat";
  const cooldownEndsAt = requestStatusQuery.data?.data.cooldownEndsAt ?? null;
  const cooldownEndTime =
    cooldownEndsAt === null ? null : Date.parse(cooldownEndsAt);

  useEffect(() => {
    if (cooldownEndTime === null || !Number.isFinite(cooldownEndTime)) {
      return;
    }

    const initializeTimeTimeout = window.setTimeout(
      () => setCurrentTime(Date.now()),
      0,
    );
    const cooldownExpiryTimeout = window.setTimeout(
      () => setCurrentTime(Date.now()),
      Math.max(0, cooldownEndTime - Date.now()),
    );

    return () => {
      window.clearTimeout(initializeTimeTimeout);
      window.clearTimeout(cooldownExpiryTimeout);
    };
  }, [cooldownEndTime]);

  const cooldownActive =
    cooldownEndTime !== null &&
    Number.isFinite(cooldownEndTime) &&
    (currentTime === null || cooldownEndTime > currentTime);
  const hasActiveRequest =
    requestStatusQuery.data?.data.hasActiveRequest === true;
  const showFreeForm =
    !requestStatusEnabled ||
    (!requestStatusQuery.isPending &&
      !requestStatusQuery.isError &&
      !hasActiveRequest &&
      !cooldownActive);

  return (
    <main className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 pt-4 pb-24 md:px-6 md:py-6 lg:px-8">
      <div className="rounded-xl border p-4 md:p-6">
        <div className="grid gap-6 lg:grid-cols-2">
          <ListingGallery
            images={listing.photos}
            name={listing.title}
            showStateControl={false}
          />
          <div className="flex flex-col gap-4">
            <ListingSummary
              listingType={listing.listingType}
              name={listing.title}
              category={displayCategory}
              unit={listing.unit}
              unitPrice={
                listing.listingType === "paid" ? latestUnitPrice : null
              }
            />
            <ListingMetadata
              description={listing.description}
              stock={listing.stockQuantity}
              unit={listing.unit}
              district={listing.location.districtName}
              city={listing.location.regencyName}
            />
            <SupplierSummary
              name={listing.supplier.businessName}
              supplierType={supplierBusinessType}
              district={listing.supplier.districtName}
              city={listing.supplier.regencyName}
              isVerified={listing.supplier.isVerified}
            />

            {listing.listingType === "paid" ? (
              <div className="flex flex-col gap-4 rounded-xl border p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold">Pesan Barang</h3>
                    <p className="text-muted-foreground text-xs">
                      Pemesanan awal barang berbayar.
                    </p>
                  </div>
                  <span className="rounded-md border px-2 py-1 text-xs">
                    Berbayar
                  </span>
                </div>
                <QuantitySelector
                  id="paid-quantity"
                  value={quantity}
                  unit={listing.unit}
                  stock={listing.stockQuantity}
                  disabled={
                    orderMutation.isPending ||
                    viewerQuery.isPending ||
                    createdOrderCode !== null
                  }
                  error={quantityError}
                  onChange={(value) => {
                    setQuantity(value);
                    setQuantityError(null);
                    setOrderError(null);
                  }}
                />
                {latestUnitPrice !== null ? (
                  <PriceSummary
                    unitPrice={latestUnitPrice}
                    quantity={
                      validateQuantity(quantity, listing.stockQuantity).value
                    }
                    unit={listing.unit}
                  />
                ) : (
                  <Alert variant="destructive">
                    <AlertTitle>Harga tidak tersedia</AlertTitle>
                    <AlertDescription>
                      Barang ini belum memiliki harga yang dapat digunakan.
                    </AlertDescription>
                  </Alert>
                )}
                {createdOrderCode !== null ? (
                  <Alert>
                    <CheckCircle2 className="size-4" aria-hidden="true" />
                    <AlertTitle>Pesanan berhasil dibuat</AlertTitle>
                    <AlertDescription>
                      Kode pesanan {createdOrderCode}. Status Menunggu pembayaran;
                      pembayaran belum dimulai.
                    </AlertDescription>
                  </Alert>
                ) : null}
                {orderError ? (
                  <ErrorAlert
                    title={orderErrorTitle}
                    description={actionErrorMessage(orderError)}
                    actionLabel={
                      orderErrorIsPriceChanged &&
                      typeof orderError.details?.currentUnitPrice === "number"
                        ? "Gunakan harga terbaru"
                        : undefined
                    }
                    onAction={
                      orderErrorIsPriceChanged &&
                      typeof orderError.details?.currentUnitPrice === "number"
                        ? () => {
                            setPriceOverride(
                              orderError.details?.currentUnitPrice as number,
                            );
                            setOrderError(null);
                          }
                        : undefined
                    }
                  />
                ) : null}
                {viewerQuery.isError ? (
                  <ErrorAlert
                    title="Gagal memeriksa sesi"
                    description="Status akun belum dapat diverifikasi. Coba muat ulang halaman."
                    actionLabel="Coba lagi"
                    onAction={() => void viewerQuery.refetch()}
                  />
                ) : null}
                <Button
                  type="button"
                  className="w-full"
                  disabled={
                    orderMutation.isPending ||
                    viewerQuery.isPending ||
                    latestUnitPrice === null ||
                    createdOrderCode !== null
                  }
                  onClick={() => void handleOrderSubmit()}
                >
                  {orderMutation.isPending ? (
                    <>
                      <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                      Memproses pesanan...
                    </>
                  ) : createdOrderCode !== null ? (
                    "Pesanan dibuat"
                  ) : (
                    "Pesan"
                  )}
                </Button>
                <p className="text-muted-foreground text-xs">
                  Harga final dihitung oleh server. Pesanan yang berhasil dibuat
                  menahan stok dan berstatus Menunggu pembayaran.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-4 rounded-xl border p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold">Minta Barang Gratis</h3>
                    <p className="text-muted-foreground text-xs">
                      Pengajuan permintaan barang tanpa pembayaran.
                    </p>
                  </div>
                  <span className="rounded-md border px-2 py-1 text-xs">
                    Gratis
                  </span>
                </div>

                {viewer?.role !== "peminta" ? (
                  <p className="text-muted-foreground text-xs">
                    Status permintaan pribadi hanya tersedia untuk Peminta yang login.
                  </p>
                ) : null}

                {requestStatusEnabled && requestStatusQuery.isPending ? (
                  <div
                    aria-busy="true"
                    aria-live="polite"
                    className="flex flex-col gap-2 rounded-lg border p-3"
                  >
                    <Skeleton shape="line" width="45%" height={14} />
                    <Skeleton shape="line" width="80%" height={12} />
                    <Skeleton shape="line" width="35%" height={12} />
                  </div>
                ) : null}

                {requestStatusEnabled && requestStatusQuery.isError ? (
                  <ErrorAlert
                    title="Gagal memuat status permintaan"
                    description="Status privat belum dapat dimuat. Formulir dinonaktifkan sampai data berhasil dimuat."
                    actionLabel="Coba lagi"
                    onAction={() => void requestStatusQuery.refetch()}
                  />
                ) : null}

                {requestStatus !== null && !requestStatusQuery.isError ? (
                  <div className="flex flex-col gap-3 rounded-lg border p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-medium">
                        Status permintaan kamu
                      </span>
                      <RequestStatusBadge
                        status={REQUEST_STATUS_LABELS[requestStatus]}
                      />
                    </div>
                    <p className="text-muted-foreground text-xs leading-relaxed">
                      {REQUEST_STATUS_DESCRIPTIONS[requestStatus]}
                    </p>
                    {requestStatus === "pending" ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => void requestStatusQuery.refetch()}
                      >
                        <Clock className="size-3.5" aria-hidden="true" />
                        Perbarui status
                      </Button>
                    ) : null}
                    {requestStatus === "approved" && requestId !== null ? (
                      <div className="flex flex-col gap-2 border-t pt-3">
                        <span className="text-muted-foreground flex items-center gap-1.5 text-xs">
                          <Lock className="size-3.5" aria-hidden="true" />
                          Kontak hanya tersedia selama status Disetujui.
                        </span>
                        {!contactRequested ? (
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => setContactRequested(true)}
                          >
                            <MessageCircle className="size-3.5" aria-hidden="true" />
                            Ambil kontak WhatsApp
                          </Button>
                        ) : null}
                        {contactQuery.isPending && contactRequested ? (
                          <Button type="button" size="sm" disabled>
                            <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                            Mengambil kontak...
                          </Button>
                        ) : null}
                        {contactQuery.isError ? (
                          <ErrorAlert
                            title="Kontak tidak tersedia"
                            description="Persetujuan mungkin telah dicabut atau kontak gagal dimuat. Coba perbarui status permintaan."
                            actionLabel="Muat ulang status"
                            onAction={() => {
                              setContactRequested(false);
                              void requestStatusQuery.refetch();
                            }}
                          />
                        ) : null}
                        {contactQuery.data ? (
                          <Alert>
                            <MessageCircle className="size-4" aria-hidden="true" />
                            <AlertTitle>Kontak Pemasok tersedia</AlertTitle>
                            <AlertDescription>
                              <a
                                href={contactQuery.data.data.whatsappUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="underline underline-offset-4"
                              >
                                Hubungi via WhatsApp
                              </a>
                            </AlertDescription>
                          </Alert>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {cooldownActive && !hasActiveRequest ? (
                  <Alert>
                    <Clock className="size-4" aria-hidden="true" />
                    <AlertTitle>Cooldown pengajuan aktif</AlertTitle>
                    <AlertDescription>
                      Pengajuan ulang tersedia setelah{" "}
                      {new Date(cooldownEndsAt as string).toLocaleString("id-ID")}.
                    </AlertDescription>
                  </Alert>
                ) : null}

                {requestError ? (
                  <ErrorAlert
                    title={
                      requestError.code === "STOCK_INSUFFICIENT"
                        ? "Stok tidak mencukupi"
                        : requestError.code === "COOLDOWN_ACTIVE"
                          ? "Cooldown pengajuan aktif"
                          : requestError.code === "QUOTA_EXCEEDED"
                            ? "Batas permintaan tercapai"
                            : "Permintaan belum dapat dikirim"
                    }
                    description={actionErrorMessage(requestError)}
                  />
                ) : null}

                {showFreeForm ? (
                  <form
                    className="flex flex-col gap-4"
                    onSubmit={(event) => void handleFreeRequestSubmit(event)}
                    noValidate
                  >
                    <Alert>
                      <Info className="size-4" aria-hidden="true" />
                      <AlertTitle>Pemasok berhak menyetujui atau menolak</AlertTitle>
                      <AlertDescription>
                        Pengajuan berstatus Menunggu dan belum mengurangi stok.
                        Stok berkurang setelah Pemasok menyetujui permintaan.
                      </AlertDescription>
                    </Alert>
                    <QuantitySelector
                      id="free-quantity"
                      value={quantity}
                      unit={listing.unit}
                      stock={listing.stockQuantity}
                      disabled={
                        freeRequestMutation.isPending ||
                        viewerQuery.isPending ||
                        viewerQuery.isError
                      }
                      error={quantityError}
                      onChange={(value) => {
                        setQuantity(value);
                        setQuantityError(null);
                        setRequestError(null);
                      }}
                    />
                    <RequestNoteField
                      id="free-note"
                      value={note}
                      error={noteError}
                      disabled={
                        freeRequestMutation.isPending ||
                        viewerQuery.isPending ||
                        viewerQuery.isError
                      }
                      onChange={(value) => {
                        setNote(value);
                        setNoteError(null);
                        setRequestError(null);
                      }}
                    />
                    {viewerQuery.isError ? (
                      <ErrorAlert
                        title="Gagal memeriksa sesi"
                        description="Status akun belum dapat diverifikasi. Coba muat ulang halaman."
                        actionLabel="Coba lagi"
                        onAction={() => void viewerQuery.refetch()}
                      />
                    ) : null}
                    <Button
                      type="submit"
                      className="w-full"
                      disabled={
                        freeRequestMutation.isPending ||
                        viewerQuery.isPending ||
                        viewerQuery.isError
                      }
                    >
                      {freeRequestMutation.isPending ? (
                        <>
                          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                          Mengirim...
                        </>
                      ) : (
                        "Minta barang"
                      )}
                    </Button>
                    <p className="text-muted-foreground text-xs">
                      Tidak ada pembayaran. Permintaan berstatus Menunggu sampai
                      Pemasok memutuskan.
                    </p>
                  </form>
                ) : null}
              </div>
            )}
          </div>
        </div>
      </div>
    </main>
  );
};
