"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, ArrowLeft, ChevronRight, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { ProductDetailOne } from "@/components/commercn/product-details/product-detail-01";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { CATEGORY_LABELS } from "@/features/explore/dummy-listings";
import { hasActiveExploreReturnState } from "@/features/explore/explore-scroll";
import { fetchPublicListingDetail } from "@/features/explore/queries/fetchers";
import { exploreQueryKeys } from "@/features/explore/queries/keys";
import {
  BUSINESS_TYPE_LABELS,
  type ExploreListingDetail,
  formatLocationLabel,
} from "@/features/listing/listing-detail-utils";
import {
  OrderConfirmationDialog,
  type OrderCreateErrorState,
} from "@/features/order/components/checkout/order-confirmation-dialog";
import { fetchCurrentUserMe } from "@/features/order/queries/fetchers";
import { useCreateOrder } from "@/features/order/queries/hooks";
import { ApiClientError } from "@/lib/api-client";

interface ListingDetailViewProps {
  listingId: string;
  initialDetail?: ExploreListingDetail | null;
  initialStatus?: "ready" | "not_found" | "fetch";
}

interface PreOrderGuardNotice {
  title: string;
  message: string;
  actionLabel?: string;
  actionHref?: string;
  canRetry?: boolean;
}

const NOT_FOUND_MESSAGE = "Barang tidak ditemukan atau sudah tidak tersedia.";

const ListingDetailSkeleton = () => (
  <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:gap-10">
    <div className="flex flex-col-reverse gap-3 sm:flex-row lg:col-span-6">
      <div className="flex flex-row gap-2 sm:w-20 sm:flex-col">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="size-16 rounded-lg sm:size-20" />
        ))}
      </div>
      <Skeleton className="aspect-4/3 flex-1 rounded-xl sm:aspect-square" />
    </div>
    <div className="flex flex-col gap-5 lg:col-span-6">
      <div className="flex gap-2">
        <Skeleton className="h-5 w-32 rounded-full" />
        <Skeleton className="h-5 w-20 rounded-full" />
      </div>
      <Skeleton className="h-9 w-4/5 rounded-md" />
      <Skeleton className="h-9 w-48 rounded-md" />
      <Skeleton className="h-24 w-full rounded-xl" />
      <Skeleton className="h-12 w-full rounded-lg" />
      <Skeleton className="h-28 w-full rounded-xl" />
    </div>
  </div>
);

export const ListingDetailView = ({
  listingId,
  initialDetail = null,
  initialStatus = "fetch",
}: ListingDetailViewProps) => {
  const router = useRouter();
  const queryClient = useQueryClient();
  const createOrderMutation = useCreateOrder();
  const shouldFetchClient = initialStatus === "fetch" && initialDetail === null;

  const [isCheckingAccount, setIsCheckingAccount] = useState(false);
  const [preOrderNotice, setPreOrderNotice] =
    useState<PreOrderGuardNotice | null>(null);
  const [confirmDialogOpen, setConfirmDialogOpen] = useState(false);
  const [pendingQuantity, setPendingQuantity] = useState(1);
  const [confirmedUnitPrice, setConfirmedUnitPrice] = useState<number>(0);
  const [orderErrorState, setOrderErrorState] =
    useState<OrderCreateErrorState | null>(null);

  const detailQuery = useQuery({
    queryKey: exploreQueryKeys.listings.detail(listingId),
    queryFn: ({ signal }) => fetchPublicListingDetail(listingId, signal),
    enabled: shouldFetchClient || initialStatus === "ready",
    initialData: initialDetail ?? undefined,
    staleTime: 30_000,
  });

  const detail = detailQuery.data ?? initialDetail;
  const isApiNotFound =
    detailQuery.error instanceof ApiClientError &&
    (detailQuery.error.status === 400 || detailQuery.error.status === 404);
  const isNotFound =
    (initialStatus === "not_found" && detail === null) || isApiNotFound;
  const isLoading = shouldFetchClient && detailQuery.isPending;
  const isError = shouldFetchClient && detailQuery.isError && !isApiNotFound;
  const errorMessage =
    detailQuery.error instanceof Error
      ? detailQuery.error.message
      : "Tidak dapat terhubung ke server. Periksa koneksi Anda.";

  const handleBackToExplore = () => {
    if (hasActiveExploreReturnState() && window.history.length > 1) {
      router.back();

      return;
    }

    router.push("/");
  };

  const startPaidOrderFlow = async (
    item: ExploreListingDetail,
    quantity: number,
  ) => {
    if (isCheckingAccount || createOrderMutation.isPending) {
      return;
    }

    setPendingQuantity(quantity);
    setPreOrderNotice(null);
    setOrderErrorState(null);
    setIsCheckingAccount(true);

    try {
      const me = await fetchCurrentUserMe();

      if (me.role !== "peminta") {
        setPreOrderNotice({
          title: "Akun bukan Peminta",
          message:
            "Hanya pengguna dengan peran Peminta yang dapat membuat pesanan berbayar.",
        });

        return;
      }

      if (me.isProfileComplete !== true) {
        setPreOrderNotice({
          title: "Profil Peminta belum lengkap",
          message:
            "Lengkapi nama, wilayah, dan nomor WhatsApp pada profil Peminta terlebih dahulu sebelum membuat pesanan.",
          actionLabel: "Lengkapi Profil",
          actionHref: "/profile",
        });

        return;
      }

      setPendingQuantity(quantity);
      setConfirmedUnitPrice(item.pricePerUnit ?? 0);
      setConfirmDialogOpen(true);
    } catch (error) {
      if (error instanceof ApiClientError && error.status === 401) {
        router.push(
          `/login?callbackUrl=${encodeURIComponent(`/listings/${item.id}`)}`,
        );

        return;
      }

      setPreOrderNotice({
        title: "Gagal memeriksa status akun",
        message:
          error instanceof Error
            ? error.message
            : "Tidak dapat terhubung ke server. Periksa koneksi Anda.",
        canRetry: true,
      });
    } finally {
      setIsCheckingAccount(false);
    }
  };

  const handlePrimaryAction = (
    item: ExploreListingDetail,
    quantity: number,
  ) => {
    const isFree = item.listingType === "free" || item.pricePerUnit === null;

    if (isFree) {
      toast.add({
        title: "Pengajuan barang gratis disiapkan",
        description: `${item.title} (${quantity} ${item.unit})`,
        type: "info",
      });

      return;
    }

    void startPaidOrderFlow(item, quantity);
  };

  const handleConfirmCreateOrder = async () => {
    if (detail === null || createOrderMutation.isPending) {
      return;
    }

    setOrderErrorState(null);

    try {
      const result = await createOrderMutation.mutateAsync({
        listingId: detail.id,
        quantity: pendingQuantity,
        expectedUnitPrice: confirmedUnitPrice,
      });

      if (!result.ok) {
        const rawUpdatedPrice = result.error.details?.currentUnitPrice;
        const updatedUnitPrice =
          typeof rawUpdatedPrice === "number" &&
          Number.isFinite(rawUpdatedPrice)
            ? rawUpdatedPrice
            : undefined;

        if (
          result.error.code === "PRICE_CHANGED" &&
          updatedUnitPrice !== undefined
        ) {
          setConfirmedUnitPrice(updatedUnitPrice);
          await queryClient.invalidateQueries({
            queryKey: exploreQueryKeys.listings.detail(detail.id),
          });
        }

        if (result.error.code === "STOCK_INSUFFICIENT") {
          await detailQuery.refetch();
        }

        if (result.error.code === "UNAUTHENTICATED") {
          router.push(
            `/login?callbackUrl=${encodeURIComponent(`/listings/${detail.id}`)}`,
          );

          return;
        }

        setOrderErrorState({
          code: result.error.code,
          message: result.error.message,
          updatedUnitPrice,
        });

        return;
      }

      setConfirmDialogOpen(false);
      router.push(`/orders/${result.data.id}`);
    } catch {
      setOrderErrorState({
        code: "NETWORK_ERROR",
        message:
          "Koneksi terputus saat membuat pesanan. Periksa internet Anda lalu coba lagi.",
        isNetworkError: true,
      });
    }
  };

  let mainContent: React.ReactNode = null;

  if (isLoading) {
    mainContent = <ListingDetailSkeleton />;
  } else if (isNotFound) {
    mainContent = (
      <div className="border-border bg-card flex flex-col items-center justify-center gap-4 rounded-xl border px-6 py-14 text-center">
        <AlertCircle
          className="text-muted-foreground size-8"
          aria-hidden="true"
        />
        <div className="flex max-w-md flex-col gap-1">
          <h1 className="text-foreground text-lg font-semibold">
            Material tidak ditemukan
          </h1>
          <p className="text-muted-foreground text-sm">{NOT_FOUND_MESSAGE}</p>
        </div>
        <Button type="button" size="default" onClick={handleBackToExplore}>
          Kembali ke katalog material
        </Button>
      </div>
    );
  } else if (isError) {
    mainContent = (
      <Alert variant="destructive">
        <AlertCircle className="size-4" aria-hidden="true" />
        <AlertTitle>Gagal memuat detail material</AlertTitle>
        <AlertDescription className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <span>{errorMessage}</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              void detailQuery.refetch();
            }}
          >
            <RotateCcw className="size-3.5" aria-hidden="true" />
            <span>Coba lagi</span>
          </Button>
        </AlertDescription>
      </Alert>
    );
  } else if (detail !== null) {
    mainContent = (
      <>
        {preOrderNotice !== null ? (
          <Alert variant="destructive">
            <AlertCircle className="size-4" aria-hidden="true" />
            <AlertTitle>{preOrderNotice.title}</AlertTitle>
            <AlertDescription className="mt-1 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <span>{preOrderNotice.message}</span>
              <div className="flex shrink-0 flex-wrap gap-2">
                {preOrderNotice.actionHref !== undefined &&
                preOrderNotice.actionLabel !== undefined ? (
                  <Link
                    href={preOrderNotice.actionHref}
                    className={buttonVariants({
                      size: "sm",
                      variant: "outline",
                    })}
                  >
                    {preOrderNotice.actionLabel}
                  </Link>
                ) : null}
                {preOrderNotice.canRetry === true ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      void startPaidOrderFlow(detail, pendingQuantity);
                    }}
                  >
                    <RotateCcw className="size-3.5" aria-hidden="true" />
                    <span>Coba lagi</span>
                  </Button>
                ) : null}
              </div>
            </AlertDescription>
          </Alert>
        ) : null}

        <ProductDetailOne
          title={detail.title}
          categoryLabel={CATEGORY_LABELS[detail.category]}
          categoryHref={
            detail.category === "bahan_sisa_makanan"
              ? "/"
              : `/?category=${detail.category}`
          }
          description={detail.description}
          listingType={detail.listingType}
          pricePerUnit={detail.pricePerUnit}
          stockQuantity={detail.stockQuantity}
          unit={detail.unit}
          locationLabel={formatLocationLabel(
            detail.location.districtName,
            detail.location.regencyName,
          )}
          photos={detail.photos}
          supplier={{
            businessName: detail.supplier.businessName,
            businessTypeLabel:
              BUSINESS_TYPE_LABELS[detail.supplier.businessType],
            locationLabel: formatLocationLabel(
              detail.supplier.districtName,
              detail.supplier.regencyName,
            ),
            isVerified: detail.supplier.isVerified,
          }}
          isPrimaryActionPending={
            isCheckingAccount || createOrderMutation.isPending
          }
          onPrimaryAction={(quantity) => handlePrimaryAction(detail, quantity)}
        />

        {detail.listingType === "paid" && detail.pricePerUnit !== null ? (
          <OrderConfirmationDialog
            open={confirmDialogOpen}
            onOpenChange={(nextOpen) => {
              setConfirmDialogOpen(nextOpen);

              if (!nextOpen) {
                setOrderErrorState(null);
              }
            }}
            listing={detail}
            quantity={pendingQuantity}
            confirmedUnitPrice={confirmedUnitPrice}
            isSubmitting={createOrderMutation.isPending}
            errorState={orderErrorState}
            onConfirm={() => {
              void handleConfirmCreateOrder();
            }}
            onRefreshListing={() => {
              void detailQuery.refetch();
              setConfirmDialogOpen(false);
              setOrderErrorState(null);
            }}
          />
        ) : null}
      </>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 pt-5 pb-28 sm:px-6 sm:pt-6 sm:pb-12 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Breadcrumb" className="min-w-0">
          <ol className="text-muted-foreground flex flex-wrap items-center gap-1.5 text-xs sm:text-sm">
            <li>
              <Link
                href="/"
                className="hover:text-foreground transition-colors"
              >
                Jelajah
              </Link>
            </li>
            {detail !== null && !isLoading && !isNotFound && !isError ? (
              <>
                <li aria-hidden="true">
                  <ChevronRight className="size-3.5" />
                </li>
                <li>
                  <Link
                    href={
                      detail.category === "bahan_sisa_makanan"
                        ? "/"
                        : `/?category=${detail.category}`
                    }
                    className="hover:text-foreground transition-colors"
                  >
                    {CATEGORY_LABELS[detail.category]}
                  </Link>
                </li>
                <li aria-hidden="true">
                  <ChevronRight className="size-3.5" />
                </li>
                <li
                  aria-current="page"
                  className="text-foreground max-w-52 truncate font-medium sm:max-w-xs"
                >
                  {detail.title}
                </li>
              </>
            ) : null}
          </ol>
        </nav>

        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={handleBackToExplore}
          className="text-muted-foreground hover:text-foreground -mr-2"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          <span>Kembali ke jelajah</span>
        </Button>
      </div>

      {mainContent}
    </div>
  );
};
