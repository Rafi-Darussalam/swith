"use client";

import { ChevronLeft, ChevronRight, RotateCcw } from "lucide-react";
import { useMemo } from "react";

import { Button } from "@/components/ui/button";
import { ListingCard } from "@/features/explore/components/listing-card";
import { DUMMY_FOOD_EXPLORE_LISTINGS } from "@/features/explore/dummy-listings";
import {
  PAGE_LIMIT,
  type TypeFilterValue,
  buildPaginationItems,
  filterDummyListings,
} from "@/features/explore/explore-utils";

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
  onListingNavigate?: () => void;
}

export const FoodSurplusSection = ({
  appliedQuery,
  typeFilter,
  selectedRegencyName,
  selectedDistrictName,
  page,
  onPageChange,
  onResetFilters,
  onListingNavigate,
}: FoodSurplusSectionProps) => {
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

  const totalCombinedCount = matchingDummyFoodListings.length;
  const totalPages = Math.max(1, Math.ceil(totalCombinedCount / PAGE_LIMIT));
  const currentPage = Math.min(page, totalPages);
  const startIndex = (currentPage - 1) * PAGE_LIMIT;
  const visibleListings = matchingDummyFoodListings.slice(
    startIndex,
    startIndex + PAGE_LIMIT,
  );
  const paginationItems = buildPaginationItems(currentPage, totalPages);

  const sectionContent =
    visibleListings.length === 0 ? (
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
    ) : (
      <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {visibleListings.map((listing) => (
          <ListingCard
            key={listing.id}
            listing={listing}
            onNavigate={onListingNavigate}
          />
        ))}
      </div>
    );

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
          {`Menampilkan ${visibleListings.length} dari ${totalCombinedCount} bahan makanan sisa · Terbaru`}
        </p>
      </div>

      {sectionContent}

      {visibleListings.length > 0 ? (
        <nav
          aria-label="Navigasi halaman bahan makanan sisa"
          className="border-border mt-2 flex flex-col items-center justify-between gap-3 border-t pt-5 sm:flex-row"
        >
          <p className="numeric text-muted-foreground text-xs sm:text-[13px]">
            Halaman {currentPage} dari {totalPages}
          </p>

          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={currentPage <= 1}
              onClick={() => {
                onPageChange(currentPage - 1, totalPages);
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

              const isCurrent = item === currentPage;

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
              disabled={currentPage >= totalPages}
              onClick={() => {
                onPageChange(currentPage + 1, totalPages);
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
