"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { BadgeCheck, MapPin, Package, RefreshCw, Store } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { ApiClientError, toApiClientError } from "@/lib/api-client";
import {
  cancelFreeRequestAction,
  createFreeRequestAction,
} from "@/modules/free-request/actions";
import type { PublicListingDetail } from "@/features/listing/public-listing-detail";
import { listingKeys, viewerKeys } from "@/features/listing/public-listing-keys";

const viewerResponseSchema = z.object({
  data: z.object({
    role: z.enum(["pemasok", "peminta", "admin"]),
    isProfileComplete: z.boolean().nullable(),
  }),
});

const requestStatusResponseSchema = z.object({
  data: z.object({
    hasActiveRequest: z.boolean(),
    requestId: z.string().nullable(),
    status: z.enum([
      "pending",
      "approved",
      "rejected",
      "cancelled",
      "expired",
      "cancelled_by_supplier",
    ]).nullable(),
    requestedQuantity: z.number().int().nullable(),
    cooldownEndsAt: z.string().nullable(),
  }),
});

const contactResponseSchema = z.object({
  data: z.object({
    whatsappUrl: z.url().refine((value) => value.startsWith("https://wa.me/")),
  }),
});

type Viewer = {
  role: "guest" | "pemasok" | "peminta" | "admin";
  isProfileComplete: boolean;
};

type RequestStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "cancelled"
  | "expired"
  | "cancelled_by_supplier";

const STATUS_LABELS: Record<RequestStatus, string> = {
  pending: "Menunggu",
  approved: "Disetujui",
  rejected: "Ditolak",
  cancelled: "Dibatalkan",
  expired: "Kedaluwarsa",
  cancelled_by_supplier: "Persetujuan dibatalkan",
};

const STATUS_DESCRIPTIONS: Record<RequestStatus, string> = {
  pending: "Permintaan menunggu keputusan pemasok. Stok belum dikurangi.",
  approved: "Permintaan disetujui. Kontak pemasok tersedia saat diminta.",
  rejected: "Permintaan ditolak oleh pemasok. Kamu dapat mengajukan kembali.",
  cancelled: "Permintaan dibatalkan. Pengajuan ulang mengikuti masa tunggu.",
  expired: "Permintaan kedaluwarsa sebelum diproses.",
  cancelled_by_supplier: "Persetujuan dibatalkan oleh pemasok. Kontak tidak lagi tersedia.",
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

const formatRupiah = (amount: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount);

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
    { credentials: "same-origin", cache: "no-store" },
  );

  return await parseResponse(response, requestStatusResponseSchema);
};

const fetchRequestContact = async (requestId: string) => {
  const response = await fetch(
    "/api/v1/free-requests/" + encodeURIComponent(requestId) + "/contact",
    { credentials: "same-origin", cache: "no-store" },
  );

  return await parseResponse(response, contactResponseSchema);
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
  const [note, setNote] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [selectedPhoto, setSelectedPhoto] = useState<string | null>(null);
  const [contactRequested, setContactRequested] = useState(false);
  const [now, setNow] = useState(() => Date.now());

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
  const cooldownEndsAt = requestStatusQuery.data?.data.cooldownEndsAt ?? null;
  const cooldownEndTime =
    cooldownEndsAt === null ? null : Date.parse(cooldownEndsAt);
  const cooldownActive =
    cooldownEndTime !== null &&
    Number.isFinite(cooldownEndTime) &&
    cooldownEndTime > now;

  useEffect(() => {
    if (
      cooldownEndTime === null ||
      !Number.isFinite(cooldownEndTime) ||
      cooldownEndTime <= now
    ) {
      return;
    }

    const timeout = window.setTimeout(
      () => setNow(Date.now()),
      Math.max(0, cooldownEndTime - now) + 50,
    );

    return () => window.clearTimeout(timeout);
  }, [cooldownEndTime, now]);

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

  const createRequestMutation = useMutation({
    mutationFn: createFreeRequestAction,
  });
  const cancelRequestMutation = useMutation({
    mutationFn: cancelFreeRequestAction,
  });

  const handleActionError = (code: string, message: string) => {
    if (code === "UNAUTHENTICATED") {
      router.push("/login?callbackUrl=" + encodeURIComponent(pathname));
      return;
    }

    if (code === "PROFILE_INCOMPLETE") {
      router.push("/profile");
      return;
    }

    setFormError(message);
    if (
      code === "STOCK_INSUFFICIENT" ||
      code === "QUOTA_EXCEEDED" ||
      code === "COOLDOWN_ACTIVE"
    ) {
      router.refresh();
      void queryClient.invalidateQueries({
        queryKey: listingKeys.myRequestStatus(listing.id),
      });
    }
  };

  const handleCreateRequest = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);

    if (viewer === undefined) return;

    if (viewer.role === "guest") {
      router.push("/login?callbackUrl=" + encodeURIComponent(pathname));
      return;
    }

    if (viewer.role !== "peminta") {
      setFormError("Hanya akun Peminta yang dapat mengajukan permintaan.");
      return;
    }

    if (!viewer.isProfileComplete) {
      router.push("/profile");
      return;
    }

    if (!/^[0-9]+$/u.test(quantity)) {
      setFormError("Jumlah harus berupa bilangan bulat positif.");
      return;
    }

    const parsedQuantity = Number(quantity);
    if (
      !Number.isSafeInteger(parsedQuantity) ||
      parsedQuantity < 1 ||
      parsedQuantity > 1_000_000 ||
      parsedQuantity > listing.stockQuantity
    ) {
      setFormError("Jumlah harus tersedia dan tidak boleh melebihi stok.");
      return;
    }

    const trimmedNote = note.trim();
    if (
      (trimmedNote.length > 0 && trimmedNote.length < 2) ||
      trimmedNote.length > 300
    ) {
      setFormError("Catatan harus kosong atau berisi 2–300 karakter.");
      return;
    }

    try {
      const result = await createRequestMutation.mutateAsync({
        listingId: listing.id,
        quantity: String(parsedQuantity),
        note: trimmedNote.length > 0 ? trimmedNote : undefined,
      });

      if (!result.ok) {
        handleActionError(result.error.code, result.error.message);
        return;
      }

      setQuantity("1");
      setNote("");
      setFormError(null);
      setContactRequested(false);
      toast.add({
        title: "Permintaan berhasil dikirim",
        description: "Permintaan menunggu keputusan pemasok. Stok belum dikurangi.",
        type: "success",
      });
      await queryClient.invalidateQueries({
        queryKey: listingKeys.myRequestStatus(listing.id),
      });
    } catch {
      setFormError("Permintaan belum terkirim karena gangguan jaringan. Coba lagi.");
    }
  };

  const handleCancelRequest = async () => {
    if (requestId === null) return;

    setFormError(null);
    try {
      const result = await cancelRequestMutation.mutateAsync({
        freeRequestId: requestId,
      });

      if (!result.ok) {
        handleActionError(result.error.code, result.error.message);
        return;
      }

      setContactRequested(false);
      toast.add({
        title: "Permintaan dibatalkan",
        description: "Status permintaan telah diperbarui.",
        type: "success",
      });
      await queryClient.invalidateQueries({
        queryKey: listingKeys.myRequestStatus(listing.id),
      });
    } catch {
      setFormError("Permintaan belum dapat dibatalkan. Coba lagi.");
    }
  };

  const photos = listing.photos;
  const activePhoto = selectedPhoto ?? photos[0] ?? null;
  const categoryLabel = CATEGORY_LABELS[listing.category] ?? listing.category;
  const businessType =
    BUSINESS_TYPE_LABELS[listing.supplier.businessType] ??
    listing.supplier.businessType;
  const stockUnavailable = listing.stockQuantity <= 0;

  return (
    <main className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 pt-4 pb-28 md:px-6 md:py-8 lg:px-8">
      <div>
        <Link
          href="/listings"
          className="text-muted-foreground hover:text-foreground inline-flex items-center text-sm transition-colors"
        >
          ← Kembali ke katalog
        </Link>
      </div>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1.2fr)_minmax(340px,0.8fr)]">
        <section className="flex min-w-0 flex-col gap-5">
          <div className="bg-muted relative aspect-[4/3] overflow-hidden rounded-xl border">
            {activePhoto !== null ? (
              <Image
                src={activePhoto}
                alt={listing.title}
                fill
                priority
                unoptimized
                sizes="(max-width: 1024px) 100vw, 60vw"
                className="object-contain"
              />
            ) : (
              <div className="text-muted-foreground flex h-full flex-col items-center justify-center gap-2">
                <Package className="size-10" aria-hidden="true" />
                <span className="text-sm">Foto belum tersedia</span>
              </div>
            )}
          </div>

          {photos.length > 1 && (
            <div className="grid grid-cols-5 gap-2 sm:grid-cols-6">
              {photos.map((photo, index) => (
                <button
                  key={photo}
                  type="button"
                  aria-label={"Tampilkan foto " + String(index + 1)}
                  aria-pressed={activePhoto === photo}
                  onClick={() => setSelectedPhoto(photo)}
                  className={
                    "bg-muted relative aspect-square overflow-hidden rounded-lg border " +
                    (activePhoto === photo
                      ? "border-primary ring-1 ring-primary"
                      : "border-border")
                  }
                >
                  <Image
                    src={photo}
                    alt={listing.title + " " + String(index + 1)}
                    fill
                    unoptimized
                    sizes="100px"
                    className="object-contain"
                  />
                </button>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline">{categoryLabel}</Badge>
            <Badge variant={listing.listingType === "free" ? "secondary" : "default"}>
              {listing.listingType === "free" ? "Gratis" : "Berbayar"}
            </Badge>
          </div>

          <div className="space-y-3">
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              {listing.title}
            </h1>
            <p className="text-muted-foreground whitespace-pre-wrap text-sm leading-7">
              {listing.description}
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Card size="sm">
              <CardContent className="flex flex-row items-center gap-3">
                <Package className="text-muted-foreground size-5" aria-hidden="true" />
                <div>
                  <p className="text-muted-foreground text-xs">Stok tersedia</p>
                  <p className="font-medium">
                    {listing.stockQuantity.toLocaleString("id-ID")} {listing.unit}
                  </p>
                </div>
              </CardContent>
            </Card>
            <Card size="sm">
              <CardContent className="flex flex-row items-center gap-3">
                <MapPin className="text-muted-foreground size-5" aria-hidden="true" />
                <div>
                  <p className="text-muted-foreground text-xs">Lokasi barang</p>
                  <p className="font-medium">
                    {listing.location.districtName}, {listing.location.regencyName}
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Store className="size-4" aria-hidden="true" />
                Informasi pemasok
              </CardTitle>
              <CardDescription>Informasi usaha yang ditampilkan secara publik.</CardDescription>
            </CardHeader>
            <CardContent className="gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium">
                  {listing.supplier.businessName || "Nama usaha tidak tersedia"}
                </span>
                {listing.supplier.isVerified && (
                  <Badge variant="secondary">
                    <BadgeCheck className="mr-1 size-3" aria-hidden="true" />
                    Terverifikasi
                  </Badge>
                )}
              </div>
              <p className="text-muted-foreground text-sm">{businessType}</p>
              <p className="text-muted-foreground text-sm">
                {listing.supplier.districtName}
                {listing.supplier.regencyName
                  ? ", " + listing.supplier.regencyName
                  : ""}
              </p>
            </CardContent>
          </Card>
        </section>

        <aside className="flex min-w-0 flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Ringkasan penawaran</CardTitle>
              <CardDescription>Informasi harga dan ketersediaan barang.</CardDescription>
            </CardHeader>
            <CardContent>
              {listing.listingType === "free" ? (
                <p className="text-2xl font-semibold">Gratis</p>
              ) : (
                <div>
                  <p className="text-muted-foreground text-xs">Harga per {listing.unit}</p>
                  <p className="text-2xl font-semibold">
                    {listing.pricePerUnit === null
                      ? "Harga tidak tersedia"
                      : formatRupiah(listing.pricePerUnit)}
                  </p>
                </div>
              )}
              <div className="border-t pt-3">
                <p className="text-muted-foreground text-xs">Stok</p>
                <p className="font-medium">
                  {listing.stockQuantity.toLocaleString("id-ID")} {listing.unit}
                </p>
              </div>
            </CardContent>
          </Card>

          {listing.listingType === "paid" ? (
            <Alert>
              <AlertTitle>Transaksi berbayar belum tersedia</AlertTitle>
              <AlertDescription>
                Harga dan stok ditampilkan dari data barang. Alur pembuatan pesanan belum tersedia pada backend branch ini.
              </AlertDescription>
            </Alert>
          ) : (
            <Card>
              <CardHeader>
                <CardTitle>Ajukan permintaan barang</CardTitle>
                <CardDescription>
                  Permintaan akan menunggu persetujuan pemasok. Stok baru berkurang setelah disetujui.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {viewerQuery.isPending ? (
                  <p className="text-muted-foreground text-sm">Memeriksa sesi akun…</p>
                ) : viewerQuery.isError ? (
                  <Alert variant="destructive">
                    <AlertTitle>Gagal memeriksa sesi</AlertTitle>
                    <AlertDescription className="flex flex-col gap-2">
                      <span>{viewerQuery.error.message}</span>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => void viewerQuery.refetch()}
                      >
                        <RefreshCw className="size-3.5" aria-hidden="true" />
                        Coba lagi
                      </Button>
                    </AlertDescription>
                  </Alert>
                ) : viewer?.role === "guest" ? (
                  <div className="flex flex-col gap-3">
                    <p className="text-muted-foreground text-sm">
                      Login dengan akun Peminta untuk mengajukan permintaan.
                    </p>
                    <Link
                      href={"/login?callbackUrl=" + encodeURIComponent(pathname)}
                      className={buttonVariants({ className: "w-full" })}
                    >
                      Login untuk meminta barang
                    </Link>
                  </div>
                ) : viewer?.role !== "peminta" ? (
                  <p className="text-muted-foreground text-sm">
                    Hanya akun Peminta yang dapat mengajukan permintaan barang gratis.
                  </p>
                ) : !viewer.isProfileComplete ? (
                  <div className="flex flex-col gap-3">
                    <p className="text-muted-foreground text-sm">
                      Lengkapi profil Peminta sebelum mengajukan permintaan.
                    </p>
                    <Link href="/profile" className={buttonVariants({ className: "w-full" })}>
                      Lengkapi profil
                    </Link>
                  </div>
                ) : requestStatusQuery.isPending ? (
                  <p className="text-muted-foreground text-sm">Memuat status permintaan…</p>
                ) : requestStatusQuery.isError ? (
                  <Alert variant="destructive">
                    <AlertTitle>Gagal memuat status permintaan</AlertTitle>
                    <AlertDescription className="flex flex-col gap-2">
                      <span>{requestStatusQuery.error.message}</span>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => void requestStatusQuery.refetch()}
                      >
                        <RefreshCw className="size-3.5" aria-hidden="true" />
                        Coba lagi
                      </Button>
                    </AlertDescription>
                  </Alert>
                ) : (
                  <div className="flex flex-col gap-4">
                    {requestStatus !== null && (
                      <div className="bg-muted/50 flex flex-col gap-2 rounded-lg border p-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-medium">Status permintaan terakhir</span>
                          <Badge variant={requestStatus === "approved" ? "default" : "secondary"}>
                            {STATUS_LABELS[requestStatus]}
                          </Badge>
                        </div>
                        <p className="text-muted-foreground text-sm">
                          {STATUS_DESCRIPTIONS[requestStatus]}
                        </p>
                        {requestStatus === "pending" && requestId !== null && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={cancelRequestMutation.isPending}
                            onClick={() => void handleCancelRequest()}
                          >
                            {cancelRequestMutation.isPending ? "Membatalkan…" : "Batalkan permintaan"}
                          </Button>
                        )}
                        {requestStatus === "approved" && requestId !== null && (
                          <div className="flex flex-col gap-2">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={contactQuery.isFetching}
                              onClick={() => setContactRequested(true)}
                            >
                              {contactQuery.isFetching ? "Memuat kontak…" : "Tampilkan kontak pemasok"}
                            </Button>
                            {contactQuery.isError && (
                              <Alert variant="destructive">
                                <AlertDescription className="flex flex-col gap-2">
                                  <span>{contactQuery.error.message}</span>
                                  <Button type="button" size="sm" variant="outline" onClick={() => void contactQuery.refetch()}>
                                    Coba lagi
                                  </Button>
                                </AlertDescription>
                              </Alert>
                            )}
                            {contactQuery.data?.data.whatsappUrl && (
                              <a
                                href={contactQuery.data.data.whatsappUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className={buttonVariants({ variant: "default", className: "w-full" })}
                              >
                                Buka WhatsApp
                              </a>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {cooldownActive && cooldownEndsAt !== null && (
                      <Alert>
                        <AlertTitle>Masa tunggu pengajuan ulang</AlertTitle>
                        <AlertDescription>
                          Kamu dapat mengajukan kembali setelah{" "}
                          {new Intl.DateTimeFormat("id-ID", {
                            dateStyle: "medium",
                            timeStyle: "short",
                          }).format(new Date(cooldownEndsAt))}.
                        </AlertDescription>
                      </Alert>
                    )}

                    {stockUnavailable ? (
                      <Alert>
                        <AlertTitle>Stok sedang habis</AlertTitle>
                        <AlertDescription>
                          Permintaan baru tidak dapat diajukan saat stok kosong.
                        </AlertDescription>
                      </Alert>
                    ) : requestStatus === "pending" || requestStatus === "approved" ? null : cooldownActive ? null : (
                      <form className="flex flex-col gap-3" onSubmit={(event) => void handleCreateRequest(event)}>
                        <div className="flex flex-col gap-1.5">
                          <label htmlFor="free-request-quantity" className="text-sm font-medium">
                            Jumlah ({listing.unit})
                          </label>
                          <Input
                            id="free-request-quantity"
                            type="number"
                            inputMode="numeric"
                            min={1}
                            max={Math.min(listing.stockQuantity, 1_000_000)}
                            step={1}
                            value={quantity}
                            onChange={(event) => setQuantity(event.target.value)}
                            disabled={createRequestMutation.isPending}
                            required
                          />
                        </div>
                        <div className="flex flex-col gap-1.5">
                          <label htmlFor="free-request-note" className="text-sm font-medium">
                            Catatan (opsional)
                          </label>
                          <Textarea
                            id="free-request-note"
                            value={note}
                            maxLength={300}
                            rows={3}
                            onChange={(event) => setNote(event.target.value)}
                            placeholder="Tambahkan catatan untuk pemasok"
                            disabled={createRequestMutation.isPending}
                          />
                          <p className="text-muted-foreground text-right text-xs">
                            {note.length}/300
                          </p>
                        </div>
                        {formError !== null && (
                          <Alert variant="destructive">
                            <AlertTitle>Permintaan belum diproses</AlertTitle>
                            <AlertDescription>{formError}</AlertDescription>
                          </Alert>
                        )}
                        <Button
                          type="submit"
                          className="w-full"
                          disabled={createRequestMutation.isPending}
                        >
                          {createRequestMutation.isPending ? "Mengirim permintaan…" : "Kirim permintaan"}
                        </Button>
                      </form>
                    )}

                    {formError !== null &&
                      (requestStatus === "pending" || requestStatus === "approved") && (
                        <Alert variant="destructive">
                          <AlertDescription>{formError}</AlertDescription>
                        </Alert>
                      )}
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </aside>
      </div>
    </main>
  );
};
