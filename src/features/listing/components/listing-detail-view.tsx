"use client";

import { useQuery } from "@tanstack/react-query";
import { AlertCircle, ArrowLeft, ChevronRight, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { ProductDetailOne } from "@/components/commercn/product-details/product-detail-01";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import {
  CATEGORY_LABELS,
  formatRupiah,
} from "@/features/explore/dummy-listings";
import { hasActiveExploreReturnState } from "@/features/explore/explore-scroll";
import { fetchPublicListingDetail } from "@/features/explore/queries/fetchers";
import { exploreQueryKeys } from "@/features/explore/queries/keys";
import {
  BUSINESS_TYPE_LABELS,
  type ExploreListingDetail,
  formatLocationLabel,
} from "@/features/listing/listing-detail-utils";
import { ApiClientError } from "@/lib/api-client";

interface ListingDetailViewProps {
  listingId: string;
  initialDetail?: ExploreListingDetail | null;
  initialStatus?: "ready" | "not_found" | "fetch";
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
  const shouldFetchClient = initialStatus === "fetch" && initialDetail === null;

  const detailQuery = useQuery({
    queryKey: exploreQueryKeys.listings.detail(listingId),
    queryFn: ({ signal }) => fetchPublicListingDetail(listingId, signal),
    enabled: shouldFetchClient,
    initialData: initialDetail ?? undefined,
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

    const total = (item.pricePerUnit ?? 0) * quantity;

    toast.add({
      title: "Ringkasan pembelian disiapkan",
      description: `${quantity} ${item.unit} · Estimasi ${formatRupiah(total)}`,
      type: "success",
    });
  };

  const handleAddToCart = (item: ExploreListingDetail, quantity: number) => {
    toast.add({
      title: "Ditambahkan ke keranjang",
      description: `${item.title} (${quantity} ${item.unit})`,
      type: "success",
    });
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
          businessTypeLabel: BUSINESS_TYPE_LABELS[detail.supplier.businessType],
          locationLabel: formatLocationLabel(
            detail.supplier.districtName,
            detail.supplier.regencyName,
          ),
          isVerified: detail.supplier.isVerified,
        }}
        onPrimaryAction={(quantity) => handlePrimaryAction(detail, quantity)}
        onAddToCart={(quantity) => handleAddToCart(detail, quantity)}
      />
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
