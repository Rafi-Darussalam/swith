"use client";

import { AlertCircle, ArrowLeft, ChevronRight, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { ProductDetailOne } from "@/components/commercn/product-details/product-detail-01";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import {
  CATEGORY_LABELS,
  formatRupiah,
} from "@/features/explore/dummy-listings";
import {
  BUSINESS_TYPE_LABELS,
  type ExploreListingDetail,
  formatLocationLabel,
  getDummyListingDetail,
  publicListingDetailResponseSchema,
} from "@/features/listing/listing-detail-utils";
import { cn } from "@/lib/utils";

interface ListingDetailViewProps {
  listingId: string;
  initialDetail?: ExploreListingDetail | null;
  initialStatus?: "ready" | "not_found" | "fetch";
}

type ViewState =
  | { status: "loading" }
  | { status: "ready"; detail: ExploreListingDetail }
  | { status: "not_found"; message: string }
  | { status: "error"; message: string };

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

const fetchListingDetailState = async (
  listingId: string,
  signal?: AbortSignal,
): Promise<ViewState> => {
  const dummyDetail = getDummyListingDetail(listingId);

  if (dummyDetail !== null) {
    return { status: "ready", detail: dummyDetail };
  }

  try {
    const response = await fetch(
      `/api/v1/listings/${encodeURIComponent(listingId)}`,
      { signal },
    );

    if (response.status === 400 || response.status === 404) {
      return {
        status: "not_found",
        message: "Barang tidak ditemukan atau sudah tidak tersedia.",
      };
    }

    if (!response.ok) {
      return {
        status: "error",
        message: "Gagal memuat detail barang. Silakan coba lagi.",
      };
    }

    const json: unknown = await response.json();
    const parsed = publicListingDetailResponseSchema.safeParse(json);

    if (!parsed.success) {
      return {
        status: "error",
        message: "Format data detail barang tidak sesuai.",
      };
    }

    return { status: "ready", detail: parsed.data.data };
  } catch {
    return {
      status: "error",
      message: "Tidak dapat terhubung ke server. Periksa koneksi Anda.",
    };
  }
};

export const ListingDetailView = ({
  listingId,
  initialDetail = null,
  initialStatus = "fetch",
}: ListingDetailViewProps) => {
  const [state, setState] = useState<ViewState>(() => {
    if (initialDetail !== null) {
      return { status: "ready", detail: initialDetail };
    }

    if (initialStatus === "not_found") {
      return {
        status: "not_found",
        message: "Barang tidak ditemukan atau sudah tidak tersedia.",
      };
    }

    return { status: "loading" };
  });

  useEffect(() => {
    if (initialStatus !== "fetch" || initialDetail !== null) {
      return;
    }

    const controller = new AbortController();
    let isActive = true;

    void fetchListingDetailState(listingId, controller.signal).then(
      (nextState) => {
        if (isActive) {
          setState(nextState);
        }
      },
    );

    return () => {
      isActive = false;
      controller.abort();
    };
  }, [initialDetail, initialStatus, listingId]);

  const handleRetry = async () => {
    setState({ status: "loading" });
    const nextState = await fetchListingDetailState(listingId);

    setState(nextState);
  };

  const handlePrimaryAction = (
    detail: ExploreListingDetail,
    quantity: number,
  ) => {
    const isFree =
      detail.listingType === "free" || detail.pricePerUnit === null;

    if (isFree) {
      toast.add({
        title: "Pengajuan barang gratis disiapkan",
        description: `${detail.title} (${quantity} ${detail.unit})`,
        type: "info",
      });
      return;
    }

    const total = (detail.pricePerUnit ?? 0) * quantity;

    toast.add({
      title: "Ringkasan pembelian disiapkan",
      description: `${quantity} ${detail.unit} · Estimasi ${formatRupiah(total)}`,
      type: "success",
    });
  };

  const handleAddToCart = (detail: ExploreListingDetail, quantity: number) => {
    toast.add({
      title: "Ditambahkan ke keranjang",
      description: `${detail.title} (${quantity} ${detail.unit})`,
      type: "success",
    });
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 pt-5 pb-28 sm:px-6 sm:pt-6 sm:pb-12 lg:px-8">
      {/* Navigasi Kembali & Breadcrumb */}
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
            {state.status === "ready" ? (
              <>
                <li aria-hidden="true">
                  <ChevronRight className="size-3.5" />
                </li>
                <li>
                  <Link
                    href={
                      state.detail.category === "bahan_sisa_makanan"
                        ? "/"
                        : `/?category=${state.detail.category}`
                    }
                    className="hover:text-foreground transition-colors"
                  >
                    {CATEGORY_LABELS[state.detail.category]}
                  </Link>
                </li>
                <li aria-hidden="true">
                  <ChevronRight className="size-3.5" />
                </li>
                <li
                  aria-current="page"
                  className="text-foreground max-w-52 truncate font-medium sm:max-w-xs"
                >
                  {state.detail.title}
                </li>
              </>
            ) : null}
          </ol>
        </nav>

        <Link
          href="/"
          className={cn(
            buttonVariants({ variant: "ghost", size: "sm" }),
            "text-muted-foreground hover:text-foreground -mr-2",
          )}
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          <span>Kembali ke jelajah</span>
        </Link>
      </div>

      {state.status === "loading" ? <ListingDetailSkeleton /> : null}

      {state.status === "not_found" ? (
        <div className="border-border bg-card flex flex-col items-center justify-center gap-4 rounded-xl border px-6 py-14 text-center">
          <AlertCircle
            className="text-muted-foreground size-8"
            aria-hidden="true"
          />
          <div className="flex max-w-md flex-col gap-1">
            <h1 className="text-foreground text-lg font-semibold">
              Material tidak ditemukan
            </h1>
            <p className="text-muted-foreground text-sm">{state.message}</p>
          </div>
          <Link href="/" className={buttonVariants({ size: "default" })}>
            Kembali ke katalog material
          </Link>
        </div>
      ) : null}

      {state.status === "error" ? (
        <Alert variant="destructive">
          <AlertCircle className="size-4" aria-hidden="true" />
          <AlertTitle>Gagal memuat detail material</AlertTitle>
          <AlertDescription className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <span>{state.message}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleRetry()}
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
              <span>Coba lagi</span>
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {state.status === "ready" ? (
        <ProductDetailOne
          title={state.detail.title}
          categoryLabel={CATEGORY_LABELS[state.detail.category]}
          categoryHref={
            state.detail.category === "bahan_sisa_makanan"
              ? "/"
              : `/?category=${state.detail.category}`
          }
          description={state.detail.description}
          listingType={state.detail.listingType}
          pricePerUnit={state.detail.pricePerUnit}
          stockQuantity={state.detail.stockQuantity}
          unit={state.detail.unit}
          locationLabel={formatLocationLabel(
            state.detail.location.districtName,
            state.detail.location.regencyName,
          )}
          photos={state.detail.photos}
          supplier={{
            businessName: state.detail.supplier.businessName,
            businessTypeLabel:
              BUSINESS_TYPE_LABELS[state.detail.supplier.businessType],
            locationLabel: formatLocationLabel(
              state.detail.supplier.districtName,
              state.detail.supplier.regencyName,
            ),
            isVerified: state.detail.supplier.isVerified,
          }}
          onPrimaryAction={(quantity) =>
            handlePrimaryAction(state.detail, quantity)
          }
          onAddToCart={(quantity) => handleAddToCart(state.detail, quantity)}
        />
      ) : null}
    </div>
  );
};
