"use client";

import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ListingCard } from "@/features/explore/components/listing-card";
import { DUMMY_FOOD_EXPLORE_LISTINGS } from "@/features/explore/dummy-listings";
import {
  ALL_VALUE,
  PAGE_LIMIT,
  type TypeFilterValue,
  buildPaginationItems,
  filterDummyListings,
  publicListingsResponseSchema,
} from "@/features/explore/explore-utils";
import type { PublicListingItem } from "@/features/listing/public-listings";

const FOOD_CATEGORY = "bahan_sisa_makanan";

interface FoodSurplusSectionProps {
  appliedQuery: string;
  typeFilter: TypeFilterValue;
  regencyId: string;
  districtId: string;
  selectedRegencyName: string | null;
  selectedDistrictName: string | null;
  page: number;
  onPageChange: (nextPage: number, totalPages: number) => void;
  onResetFilters: () => void;
}

export const FoodSurplusSection = ({
  appliedQuery,
  typeFilter,
  regencyId,
  districtId,
  selectedRegencyName,
  selectedDistrictName,
  page,
  onPageChange,
  onResetFilters,
}: FoodSurplusSectionProps) => {
  const [apiListings, setApiListings] = useState<PublicListingItem[]>([]);
  const [apiTotal, setApiTotal] = useState(0);
  const [apiTotalPages, setApiTotalPages] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    const loadFoodListings = async () => {
      setIsLoading(true);
      setError(null);

      try {
        const params = new URLSearchParams();
        params.set("page", String(page));
        params.set("limit", String(PAGE_LIMIT));
        params.set("sort", "newest");
        params.set("category", FOOD_CATEGORY);

        if (typeFilter !== ALL_VALUE) {
          params.set("type", typeFilter);
        }

        if (regencyId !== ALL_VALUE) {
          params.set("regencyId", regencyId);
        }

        if (districtId !== ALL_VALUE) {
          params.set("districtId", districtId);
        }

        const trimmedQuery = appliedQuery.trim();

        if (trimmedQuery !== "") {
          params.set("q", trimmedQuery);
        }

        const response = await fetch(`/api/v1/listings?${params.toString()}`, {
          cache: "no-store",
          signal: controller.signal,
        });

        if (!response.ok) {
          setError(
            "Gagal memuat daftar bahan makanan sisa terbaru dari server. Data contoh tetap ditampilkan.",
          );
          setApiListings([]);
          setApiTotal(0);
          setApiTotalPages(1);
          setIsLoading(false);

          return;
        }

        const payload: unknown = await response.json();
        const parsed = publicListingsResponseSchema.safeParse(payload);

        if (controller.signal.aborted) {
          return;
        }

        if (!parsed.success) {
          setError(
            "Format data katalog bahan makanan sisa dari server tidak sesuai.",
          );
          setApiListings([]);
          setApiTotal(0);
          setApiTotalPages(1);
          setIsLoading(false);

          return;
        }

        setApiListings(parsed.data.data);
        setApiTotal(parsed.data.meta.total);
        setApiTotalPages(Math.max(1, parsed.data.meta.totalPages));
        setIsLoading(false);
      } catch {
        if (!controller.signal.aborted) {
          setError(
            "Tidak dapat terhubung ke layanan katalog bahan makanan sisa. Periksa koneksi atau coba lagi.",
          );
          setApiListings([]);
          setApiTotal(0);
          setApiTotalPages(1);
          setIsLoading(false);
        }
      }
    };

    void loadFoodListings();

    return () => {
      controller.abort();
    };
  }, [appliedQuery, districtId, page, regencyId, reloadNonce, typeFilter]);

  const matchingDummyFoodListings = useMemo(
    () =>
      filterDummyListings(
        DUMMY_FOOD_EXPLORE_LISTINGS,
        appliedQuery,
        typeFilter,
        FOOD_CATEGORY,
        selectedRegencyName,
        selectedDistrictName,
      ),
    [appliedQuery, selectedDistrictName, selectedRegencyName, typeFilter],
  );

  const visibleListings = useMemo(() => {
    if (page > 1) {
      return apiListings;
    }

    return [...apiListings, ...matchingDummyFoodListings];
  }, [apiListings, matchingDummyFoodListings, page]);

  const totalCombinedCount = apiTotal + matchingDummyFoodListings.length;
  const totalPages = Math.max(1, apiTotalPages);
  const paginationItems = buildPaginationItems(page, totalPages);

  let sectionContent: React.ReactNode;

  if (isLoading) {
    sectionContent = (
      <div
        aria-busy="true"
        aria-label="Memuat daftar bahan makanan sisa"
        className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5"
      >
        {Array.from({ length: 5 }, (_, index) => (
          <Skeleton key={index} className="aspect-4/5 w-full rounded-xl" />
        ))}
      </div>
    );
  } else if (visibleListings.length === 0) {
    sectionContent = (
      <div className="border-border bg-muted/30 flex flex-col items-center justify-center gap-3 rounded-xl border px-6 py-14 text-center">
        <p className="text-foreground text-base font-semibold">
          Tidak ada bahan makanan sisa yang sesuai
        </p>
        <p className="text-muted-foreground max-w-md text-sm">
          Coba ubah kata kunci pencarian atau hapus beberapa filter untuk
          melihat bahan makanan sisa lainnya di Kota Bandung.
        </p>
        <Button type="button" variant="outline" onClick={onResetFilters}>
          <RotateCcw className="size-4" aria-hidden="true" />
          <span>Reset filter</span>
        </Button>
      </div>
    );
  } else {
    sectionContent = (
      <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {visibleListings.map((listing) => (
          <ListingCard key={listing.id} listing={listing} />
        ))}
      </div>
    );
  }

  return (
    <section
      id="katalog-bahan-makanan-sisa"
      aria-labelledby="katalog-bahan-makanan-sisa-heading"
      className="border-border mt-4 flex w-full flex-col gap-4 border-t pt-6 sm:mt-6 sm:gap-5 sm:pt-8"
    >
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2
            id="katalog-bahan-makanan-sisa-heading"
            className="text-foreground text-lg font-semibold tracking-tight sm:text-xl"
          >
            Bahan Makanan Sisa
          </h2>
          <p className="text-muted-foreground text-xs sm:text-sm">
            Bahan pangan surplus layak konsumsi, olahan lanjut, atau pakan dari
            pemasok di Kota Bandung.
          </p>
        </div>

        <p className="numeric text-muted-foreground text-xs sm:text-[13px]">
          {isLoading
            ? "Memuat bahan makanan sisa..."
            : `Menampilkan ${visibleListings.length} dari ${totalCombinedCount} bahan makanan sisa · Terbaru`}
        </p>
      </div>

      {error !== null ? (
        <Alert variant="destructive">
          <AlertCircle className="size-4" aria-hidden="true" />
          <AlertTitle>Gagal memuat data terbaru</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
            <span>{error}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setReloadNonce((prev) => prev + 1);
              }}
            >
              Coba lagi
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {sectionContent}

      {!isLoading && visibleListings.length > 0 ? (
        <nav
          aria-label="Navigasi halaman bahan makanan sisa"
          className="border-border mt-2 flex flex-col items-center justify-between gap-3 border-t pt-5 sm:flex-row"
        >
          <p className="numeric text-muted-foreground text-xs sm:text-[13px]">
            Halaman {Math.min(page, totalPages)} dari {totalPages}
          </p>

          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => {
                onPageChange(page - 1, totalPages);
              }}
            >
              <ChevronLeft className="size-4" aria-hidden="true" />
              <span>Sebelumnya</span>
            </Button>

            {paginationItems.map((item, index) => {
              if (item === "ellipsis") {
                return (
                  <span
                    key={`food-ellipsis-${index}`}
                    aria-hidden="true"
                    className="text-muted-foreground px-1.5 text-sm"
                  >
                    ...
                  </span>
                );
              }

              const isCurrent = item === page;

              return (
                <Button
                  key={item}
                  type="button"
                  variant={isCurrent ? "default" : "outline"}
                  size="icon-sm"
                  aria-current={isCurrent ? "page" : undefined}
                  onClick={() => {
                    onPageChange(item, totalPages);
                  }}
                  className="numeric"
                >
                  {item}
                </Button>
              );
            })}

            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => {
                onPageChange(page + 1, totalPages);
              }}
            >
              <span>Berikutnya</span>
              <ChevronRight className="size-4" aria-hidden="true" />
            </Button>
          </div>
        </nav>
      ) : null}
    </section>
  );
};
