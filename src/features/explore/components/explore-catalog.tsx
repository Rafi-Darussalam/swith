"use client";

import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { z } from "zod";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { ListingCard } from "@/features/explore/components/listing-card";
import {
  CATEGORY_LABELS,
  CATEGORY_OPTIONS,
  DUMMY_EXPLORE_LISTINGS,
  type RegionOption,
} from "@/features/explore/dummy-listings";
import type { PublicListingItem } from "@/features/listing/public-listings";
import type { ListingCategory, ListingType } from "@/generated/prisma/enums";
import { cn } from "@/lib/utils";

type TypeFilterValue = "all" | ListingType;
type CategoryFilterValue = "all" | ListingCategory;

const ALL_VALUE = "all";
const PAGE_LIMIT = 20;
const MAX_SEARCH_LENGTH = 100;

const TYPE_OPTIONS: { value: TypeFilterValue; label: string }[] = [
  { value: "all", label: "Semua" },
  { value: "paid", label: "Berbayar" },
  { value: "free", label: "Gratis" },
];

const regionsResponseSchema = z.object({
  data: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      districts: z.array(
        z.object({
          id: z.string(),
          name: z.string(),
        }),
      ),
    }),
  ),
});

const publicListingsResponseSchema = z.object({
  data: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      category: z.enum([
        "bahan_sisa_produksi",
        "barang_berlebih",
        "barang_bekas_layak_pakai",
      ]),
      listingType: z.enum(["paid", "free"]),
      stockQuantity: z.number(),
      unit: z.string(),
      pricePerUnit: z.number().nullable(),
      location: z.object({
        regencyName: z.string(),
        districtName: z.string(),
      }),
      thumbnailUrl: z.string().nullable(),
      supplier: z.object({
        businessName: z.string(),
        businessType: z.enum(["pabrik", "toko", "bengkel", "lainnya"]),
        isVerified: z.boolean(),
      }),
    }),
  ),
  meta: z.object({
    page: z.number(),
    limit: z.number(),
    total: z.number(),
    totalPages: z.number(),
  }),
});

interface FlatDistrictOption {
  id: string;
  name: string;
  regencyId: string;
  regencyName: string;
}

const parseTypeParam = (value: string | null): TypeFilterValue => {
  if (value === "paid" || value === "free") {
    return value;
  }

  return ALL_VALUE;
};

const parseCategoryParam = (value: string | null): CategoryFilterValue => {
  if (
    value === "bahan_sisa_produksi" ||
    value === "barang_berlebih" ||
    value === "barang_bekas_layak_pakai"
  ) {
    return value;
  }

  return ALL_VALUE;
};

const parsePageParam = (value: string | null) => {
  if (value === null) {
    return 1;
  }

  const parsed = Number.parseInt(value, 10);

  if (Number.isNaN(parsed) || parsed < 1) {
    return 1;
  }

  return parsed;
};

const getCategoryTriggerLabel = (category: CategoryFilterValue) => {
  if (category === ALL_VALUE) {
    return "Semua Kategori";
  }

  return CATEGORY_LABELS[category];
};

const getRegencyLabel = (regions: RegionOption[], regencyId: string) => {
  if (regencyId === ALL_VALUE) {
    return regions.length === 1 ? regions[0].name : "Kota / Kabupaten";
  }

  const found = regions.find((region) => region.id === regencyId);

  return found?.name ?? "Kota / Kabupaten";
};

const getDistrictLabel = (
  districts: FlatDistrictOption[],
  districtId: string,
) => {
  if (districtId === ALL_VALUE) {
    return "Semua Kecamatan";
  }

  const found = districts.find((district) => district.id === districtId);

  return found?.name ?? "Semua Kecamatan";
};

const buildPaginationItems = (currentPage: number, totalPages: number) => {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }

  const pages: (number | "ellipsis")[] = [1];

  if (currentPage > 3) {
    pages.push("ellipsis");
  }

  const start = Math.max(2, currentPage - 1);
  const end = Math.min(totalPages - 1, currentPage + 1);

  for (let current = start; current <= end; current += 1) {
    pages.push(current);
  }

  if (currentPage < totalPages - 2) {
    pages.push("ellipsis");
  }

  pages.push(totalPages);

  return pages;
};

const normalizeName = (value: string) => value.trim().toLowerCase();

const filterDummyListings = (
  items: PublicListingItem[],
  query: string,
  typeFilter: TypeFilterValue,
  categoryFilter: CategoryFilterValue,
  selectedRegencyName: string | null,
  selectedDistrictName: string | null,
) => {
  const normalizedQuery = query.trim().toLowerCase();
  const matched: PublicListingItem[] = [];

  for (const item of items) {
    if (typeFilter !== ALL_VALUE && item.listingType !== typeFilter) {
      continue;
    }

    if (categoryFilter !== ALL_VALUE && item.category !== categoryFilter) {
      continue;
    }

    if (
      selectedRegencyName !== null &&
      normalizeName(item.location.regencyName) !==
        normalizeName(selectedRegencyName)
    ) {
      continue;
    }

    if (
      selectedDistrictName !== null &&
      normalizeName(item.location.districtName) !==
        normalizeName(selectedDistrictName)
    ) {
      continue;
    }

    if (normalizedQuery !== "") {
      const searchableText =
        `${item.title} ${item.supplier.businessName} ${item.location.regencyName} ${item.location.districtName}`.toLowerCase();

      if (!searchableText.includes(normalizedQuery)) {
        continue;
      }
    }

    matched.push(item);
  }

  return matched;
};

export const ExploreCatalog = () => {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const appliedQuery = (searchParams.get("q") ?? "").slice(
    0,
    MAX_SEARCH_LENGTH,
  );
  const typeFilter = parseTypeParam(searchParams.get("type"));
  const categoryFilter = parseCategoryParam(searchParams.get("category"));
  const regencyId = searchParams.get("regencyId") ?? ALL_VALUE;
  const districtId = searchParams.get("districtId") ?? ALL_VALUE;
  const page = parsePageParam(searchParams.get("page"));

  const [searchInput, setSearchInput] = useState<string | null>(null);
  const [isMobileFilterOpen, setIsMobileFilterOpen] = useState(false);

  const searchDraft = searchInput ?? appliedQuery;

  const [regions, setRegions] = useState<RegionOption[]>([]);
  const [isLoadingRegions, setIsLoadingRegions] = useState(true);

  const [apiListings, setApiListings] = useState<PublicListingItem[]>([]);
  const [apiTotal, setApiTotal] = useState(0);
  const [apiTotalPages, setApiTotalPages] = useState(1);
  const [isLoadingListings, setIsLoadingListings] = useState(true);
  const [listingsError, setListingsError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const updateQueryParams = (updates: Record<string, string | null>) => {
    const nextParams = new URLSearchParams(searchParams.toString());

    for (const [key, value] of Object.entries(updates)) {
      if (value === null || value === "" || value === ALL_VALUE) {
        nextParams.delete(key);
      } else {
        nextParams.set(key, value);
      }
    }

    const queryString = nextParams.toString();
    const nextUrl =
      queryString === "" ? pathname : `${pathname}?${queryString}`;

    router.replace(nextUrl, { scroll: false });
  };

  useEffect(() => {
    const controller = new AbortController();

    const loadRegions = async () => {
      try {
        const response = await fetch("/api/v1/regions", {
          signal: controller.signal,
        });

        if (!response.ok) {
          setIsLoadingRegions(false);

          return;
        }

        const payload: unknown = await response.json();
        const parsed = regionsResponseSchema.safeParse(payload);

        if (controller.signal.aborted) {
          return;
        }

        if (parsed.success) {
          setRegions(parsed.data.data);
        }

        setIsLoadingRegions(false);
      } catch {
        if (!controller.signal.aborted) {
          setIsLoadingRegions(false);
        }
      }
    };

    void loadRegions();

    return () => {
      controller.abort();
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    const loadListings = async () => {
      setIsLoadingListings(true);
      setListingsError(null);

      try {
        const params = new URLSearchParams();
        params.set("page", String(page));
        params.set("limit", String(PAGE_LIMIT));
        params.set("sort", "newest");

        if (typeFilter !== ALL_VALUE) {
          params.set("type", typeFilter);
        }

        if (categoryFilter !== ALL_VALUE) {
          params.set("category", categoryFilter);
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
          setListingsError(
            "Gagal memuat daftar material terbaru dari server. Data contoh tetap ditampilkan.",
          );
          setApiListings([]);
          setApiTotal(0);
          setApiTotalPages(1);
          setIsLoadingListings(false);

          return;
        }

        const payload: unknown = await response.json();
        const parsed = publicListingsResponseSchema.safeParse(payload);

        if (controller.signal.aborted) {
          return;
        }

        if (!parsed.success) {
          setListingsError("Format data katalog dari server tidak sesuai.");
          setApiListings([]);
          setApiTotal(0);
          setApiTotalPages(1);
          setIsLoadingListings(false);

          return;
        }

        setApiListings(parsed.data.data);
        setApiTotal(parsed.data.meta.total);
        setApiTotalPages(Math.max(1, parsed.data.meta.totalPages));
        setIsLoadingListings(false);
      } catch {
        if (!controller.signal.aborted) {
          setListingsError(
            "Tidak dapat terhubung ke layanan katalog. Periksa koneksi atau coba lagi.",
          );
          setApiListings([]);
          setApiTotal(0);
          setApiTotalPages(1);
          setIsLoadingListings(false);
        }
      }
    };

    void loadListings();

    return () => {
      controller.abort();
    };
  }, [
    appliedQuery,
    categoryFilter,
    districtId,
    page,
    regencyId,
    reloadNonce,
    typeFilter,
  ]);

  const allDistricts = useMemo(() => {
    const items: FlatDistrictOption[] = [];

    for (const region of regions) {
      for (const district of region.districts) {
        items.push({
          id: district.id,
          name: district.name,
          regencyId: region.id,
          regencyName: region.name,
        });
      }
    }

    return items;
  }, [regions]);

  const availableDistricts = useMemo(() => {
    if (regencyId === ALL_VALUE) {
      return allDistricts;
    }

    return allDistricts.filter((district) => district.regencyId === regencyId);
  }, [allDistricts, regencyId]);

  const selectedRegency = useMemo(
    () => regions.find((region) => region.id === regencyId) ?? null,
    [regions, regencyId],
  );

  const selectedDistrict = useMemo(
    () => allDistricts.find((district) => district.id === districtId) ?? null,
    [allDistricts, districtId],
  );

  const matchingDummyListings = useMemo(
    () =>
      filterDummyListings(
        DUMMY_EXPLORE_LISTINGS,
        appliedQuery,
        typeFilter,
        categoryFilter,
        selectedRegency?.name ?? null,
        selectedDistrict?.name ?? null,
      ),
    [
      appliedQuery,
      categoryFilter,
      selectedDistrict?.name,
      selectedRegency?.name,
      typeFilter,
    ],
  );

  const visibleListings = useMemo(() => {
    if (page > 1) {
      return apiListings;
    }

    return [...apiListings, ...matchingDummyListings];
  }, [apiListings, matchingDummyListings, page]);

  const totalCombinedCount = apiTotal + matchingDummyListings.length;
  const totalPages = Math.max(1, apiTotalPages);
  const hasMultipleRegencies = regions.length > 1;

  const activeFilterCount =
    (typeFilter === ALL_VALUE ? 0 : 1) +
    (categoryFilter === ALL_VALUE ? 0 : 1) +
    (regencyId === ALL_VALUE ? 0 : 1) +
    (districtId === ALL_VALUE ? 0 : 1);

  const hasAnyFilter = activeFilterCount > 0 || appliedQuery !== "";

  const handleSearchSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = searchDraft.trim();

    setSearchInput(null);
    updateQueryParams({ q: trimmed, page: null });
  };

  const handleClearSearch = () => {
    setSearchInput(null);
    updateQueryParams({ q: null, page: null });
  };

  const handleSelectType = (nextType: TypeFilterValue) => {
    updateQueryParams({ type: nextType, page: null });
  };

  const handleSelectCategory = (nextCategory: string | null) => {
    updateQueryParams({ category: nextCategory, page: null });
  };

  const handleSelectRegency = (nextRegency: string | null) => {
    updateQueryParams({
      regencyId: nextRegency,
      districtId: null,
      page: null,
    });
  };

  const handleSelectDistrict = (nextDistrict: string | null) => {
    const resolved = nextDistrict ?? ALL_VALUE;
    let resolvedRegency: string | null =
      regencyId === ALL_VALUE ? null : regencyId;

    if (resolved !== ALL_VALUE && resolvedRegency === null) {
      const matched = allDistricts.find((item) => item.id === resolved);

      if (matched !== undefined) {
        resolvedRegency = matched.regencyId;
      }
    }

    updateQueryParams({
      regencyId: resolvedRegency,
      districtId: resolved,
      page: null,
    });
  };

  const handleResetFilters = () => {
    setSearchInput(null);
    router.replace(pathname, { scroll: false });
  };

  const handlePageChange = (nextPage: number) => {
    const clampedPage = Math.max(1, Math.min(totalPages, nextPage));

    updateQueryParams({ page: clampedPage <= 1 ? null : String(clampedPage) });

    const sectionElement = document.querySelector("#katalog-material");

    sectionElement?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const paginationItems = buildPaginationItems(page, totalPages);

  let catalogContent: React.ReactNode;

  if (isLoadingListings) {
    catalogContent = (
      <div
        aria-busy="true"
        aria-label="Memuat daftar material"
        className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5"
      >
        {Array.from({ length: 5 }, (_, index) => (
          <Skeleton key={index} className="aspect-4/5 w-full rounded-xl" />
        ))}
      </div>
    );
  } else if (visibleListings.length === 0) {
    catalogContent = (
      <div className="border-border bg-muted/30 flex flex-col items-center justify-center gap-3 rounded-xl border px-6 py-14 text-center">
        <p className="text-foreground text-base font-semibold">
          Tidak ada barang yang sesuai
        </p>
        <p className="text-muted-foreground max-w-md text-sm">
          Coba ubah kata kunci pencarian atau hapus beberapa filter kategori dan
          kecamatan untuk melihat barang lainnya di Kota Bandung.
        </p>
        <Button type="button" variant="outline" onClick={handleResetFilters}>
          <RotateCcw className="size-4" aria-hidden="true" />
          <span>Reset filter</span>
        </Button>
      </div>
    );
  } else {
    catalogContent = (
      <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {visibleListings.map((listing) => (
          <ListingCard key={listing.id} listing={listing} />
        ))}
      </div>
    );
  }

  return (
    <section
      id="katalog-material"
      aria-label="Katalog material surplus"
      className="flex w-full flex-col gap-4 px-4 pt-5 pb-28 sm:gap-5 sm:px-6 sm:pt-6 sm:pb-12 lg:px-8"
    >
      <div className="flex flex-col gap-3">
        <form
          onSubmit={handleSearchSubmit}
          role="search"
          aria-label="Cari material surplus"
          className="flex w-full items-center gap-2"
        >
          <div className="relative flex-1">
            <Label htmlFor="explore-search-input" className="sr-only">
              Cari material atau produk
            </Label>
            <Search
              className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
              aria-hidden="true"
            />
            <Input
              id="explore-search-input"
              type="search"
              maxLength={MAX_SEARCH_LENGTH}
              value={searchDraft}
              onChange={(event) => {
                setSearchInput(event.target.value);
              }}
              placeholder="Cari kain, kayu, kardus, atau material di Kota Bandung..."
              className="h-10 pr-9 pl-9"
            />
            {searchDraft !== "" ? (
              <button
                type="button"
                onClick={handleClearSearch}
                aria-label="Hapus kata pencarian"
                className="text-muted-foreground hover:text-foreground absolute top-1/2 right-2.5 flex size-6 -translate-y-1/2 items-center justify-center rounded-md transition-colors"
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </div>

          <Button
            type="submit"
            size="lg"
            aria-label="Cari material"
            className="h-10 px-4"
          >
            <Search className="size-4" aria-hidden="true" />
            <span className="hidden sm:inline">Cari</span>
          </Button>

          <Sheet open={isMobileFilterOpen} onOpenChange={setIsMobileFilterOpen}>
            <SheetTrigger
              render={
                <Button
                  type="button"
                  variant="outline"
                  size="icon-lg"
                  aria-label="Buka filter kategori dan kecamatan"
                  className="relative sm:hidden"
                />
              }
            >
              <SlidersHorizontal className="size-4" aria-hidden="true" />
              {activeFilterCount > 0 ? (
                <span className="bg-primary text-primary-foreground absolute -top-1.5 -right-1.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full px-1 text-xs leading-none font-semibold">
                  {activeFilterCount}
                </span>
              ) : null}
            </SheetTrigger>

            <SheetContent side="bottom" className="rounded-t-2xl">
              <SheetHeader>
                <SheetTitle>Filter Material</SheetTitle>
                <SheetDescription>
                  Saring katalog berdasarkan kategori dan kecamatan di Kota
                  Bandung.
                </SheetDescription>
              </SheetHeader>

              <div className="flex flex-col gap-4 px-4">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="mobile-category-select">Kategori</Label>
                  <Select
                    value={categoryFilter}
                    onValueChange={handleSelectCategory}
                  >
                    <SelectTrigger
                      id="mobile-category-select"
                      className="w-full"
                    >
                      <SelectValue>
                        {getCategoryTriggerLabel(categoryFilter)}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={ALL_VALUE}>Semua Kategori</SelectItem>
                      {CATEGORY_OPTIONS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {hasMultipleRegencies ? (
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="mobile-regency-select">
                      Kota / Kabupaten
                    </Label>
                    <Select
                      value={regencyId}
                      onValueChange={handleSelectRegency}
                      disabled={isLoadingRegions}
                    >
                      <SelectTrigger
                        id="mobile-regency-select"
                        className="w-full"
                      >
                        <SelectValue>
                          {isLoadingRegions
                            ? "Memuat wilayah..."
                            : getRegencyLabel(regions, regencyId)}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={ALL_VALUE}>Semua Wilayah</SelectItem>
                        {regions.map((region) => (
                          <SelectItem key={region.id} value={region.id}>
                            {region.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ) : null}

                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="mobile-district-select">
                    Kecamatan (Kota Bandung)
                  </Label>
                  <Select
                    value={districtId}
                    onValueChange={handleSelectDistrict}
                    disabled={
                      isLoadingRegions || availableDistricts.length === 0
                    }
                  >
                    <SelectTrigger
                      id="mobile-district-select"
                      className="w-full"
                    >
                      <SelectValue>
                        {isLoadingRegions
                          ? "Memuat kecamatan..."
                          : getDistrictLabel(allDistricts, districtId)}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={ALL_VALUE}>Semua Kecamatan</SelectItem>
                      {availableDistricts.map((district) => (
                        <SelectItem key={district.id} value={district.id}>
                          {hasMultipleRegencies && regencyId === ALL_VALUE
                            ? `${district.name} (${district.regencyName})`
                            : district.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <SheetFooter className="flex-row gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleResetFilters}
                  className="flex-1"
                >
                  Reset Filter
                </Button>
                <Button
                  type="button"
                  onClick={() => {
                    setIsMobileFilterOpen(false);
                  }}
                  className="flex-1"
                >
                  Terapkan
                </Button>
              </SheetFooter>
            </SheetContent>
          </Sheet>
        </form>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
            <div
              role="group"
              aria-label="Filter tipe penawaran"
              className="flex shrink-0 items-center gap-1.5"
            >
              {TYPE_OPTIONS.map((option) => {
                const isActive = typeFilter === option.value;

                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => {
                      handleSelectType(option.value);
                    }}
                    className={cn(
                      "focus-visible:ring-ring/50 inline-flex h-8 shrink-0 items-center rounded-full border px-3.5 text-xs font-medium transition-colors outline-none focus-visible:ring-3 sm:h-9 sm:text-sm",
                      isActive
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-background text-foreground hover:bg-muted",
                    )}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>

            <div className="hidden items-center gap-2 sm:flex">
              <Select
                value={categoryFilter}
                onValueChange={handleSelectCategory}
              >
                <SelectTrigger
                  aria-label="Filter kategori"
                  className="h-9 rounded-full px-3.5"
                >
                  <SelectValue>
                    {getCategoryTriggerLabel(categoryFilter)}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL_VALUE}>Semua Kategori</SelectItem>
                  {CATEGORY_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {hasMultipleRegencies ? (
                <Select
                  value={regencyId}
                  onValueChange={handleSelectRegency}
                  disabled={isLoadingRegions}
                >
                  <SelectTrigger
                    aria-label="Filter kota atau kabupaten"
                    className="h-9 rounded-full px-3.5"
                  >
                    <SelectValue>
                      {isLoadingRegions
                        ? "Memuat wilayah..."
                        : getRegencyLabel(regions, regencyId)}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL_VALUE}>Semua Wilayah</SelectItem>
                    {regions.map((region) => (
                      <SelectItem key={region.id} value={region.id}>
                        {region.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <span className="border-border bg-muted/60 text-muted-foreground inline-flex h-9 items-center rounded-full border px-3.5 text-sm font-medium">
                  Kota Bandung
                </span>
              )}

              <Select
                value={districtId}
                onValueChange={handleSelectDistrict}
                disabled={isLoadingRegions || availableDistricts.length === 0}
              >
                <SelectTrigger
                  aria-label="Filter kecamatan"
                  className="h-9 rounded-full px-3.5"
                >
                  <SelectValue>
                    {isLoadingRegions
                      ? "Memuat kecamatan..."
                      : getDistrictLabel(allDistricts, districtId)}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL_VALUE}>Semua Kecamatan</SelectItem>
                  {availableDistricts.map((district) => (
                    <SelectItem key={district.id} value={district.id}>
                      {hasMultipleRegencies && regencyId === ALL_VALUE
                        ? `${district.name} (${district.regencyName})`
                        : district.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 sm:hidden">
              {CATEGORY_OPTIONS.map((option) => {
                const isActive = categoryFilter === option.value;

                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => {
                      handleSelectCategory(isActive ? ALL_VALUE : option.value);
                    }}
                    className={cn(
                      "focus-visible:ring-ring/50 inline-flex h-8 shrink-0 items-center rounded-full border px-3 text-xs font-medium transition-colors outline-none focus-visible:ring-3",
                      isActive
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-background text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>

            {hasAnyFilter ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleResetFilters}
                className="text-muted-foreground hover:text-foreground shrink-0 rounded-full"
              >
                <RotateCcw className="size-3.5" aria-hidden="true" />
                <span>Reset</span>
              </Button>
            ) : null}
          </div>

          <p className="numeric text-muted-foreground text-xs sm:text-[13px]">
            {isLoadingListings
              ? "Memuat material..."
              : `Menampilkan ${visibleListings.length} dari ${totalCombinedCount} material · Terbaru`}
          </p>
        </div>
      </div>

      {listingsError !== null ? (
        <Alert variant="destructive">
          <AlertCircle className="size-4" aria-hidden="true" />
          <AlertTitle>Gagal memuat data terbaru</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
            <span>{listingsError}</span>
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

      {catalogContent}

      {!isLoadingListings && visibleListings.length > 0 ? (
        <nav
          aria-label="Navigasi halaman katalog"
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
                handlePageChange(page - 1);
              }}
            >
              <ChevronLeft className="size-4" aria-hidden="true" />
              <span>Sebelumnya</span>
            </Button>

            {paginationItems.map((item, index) => {
              if (item === "ellipsis") {
                return (
                  <span
                    key={`ellipsis-${index}`}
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
                    handlePageChange(item);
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
                handlePageChange(page + 1);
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
