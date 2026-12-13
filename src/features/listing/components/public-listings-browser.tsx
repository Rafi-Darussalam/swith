"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { MapPin, PackageSearch, Search, X } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  CATEGORY_LABELS,
  DEMO_LISTINGS,
  formatRupiah,
} from "@/features/listing/mock/demo-listings";

const PAGE_SIZE = 8;

export const PublicListingsBrowser = () => {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [listingType, setListingType] = useState("all");
  const [regency, setRegency] = useState("all");
  const [district, setDistrict] = useState("all");
  const [page, setPage] = useState(1);

  const regions = useMemo(
    () => [...new Set(DEMO_LISTINGS.map((item) => item.regencyName))].sort(),
    []
  );
  const districts = useMemo(
    () =>
      [
        ...new Set(
          DEMO_LISTINGS.filter(
            (item) => regency === "all" || item.regencyName === regency
          ).map((item) => item.districtName)
        ),
      ].sort(),
    [regency]
  );

  const results = useMemo(() => {
    const term = search.trim().toLocaleLowerCase("id-ID");

    return DEMO_LISTINGS.filter(
      (item) => item.status === "active" && item.supplierVerified
    ).filter((item) => {
      const matchesSearch =
        term.length === 0 ||
        item.title.toLocaleLowerCase("id-ID").includes(term) ||
        item.description.toLocaleLowerCase("id-ID").includes(term);
      const matchesCategory =
        category === "all" || item.category === category;
      const matchesType =
        listingType === "all" || item.listingType === listingType;
      const matchesRegion =
        regency === "all" || item.regencyName === regency;
      const matchesDistrict =
        district === "all" || item.districtName === district;

      return (
        matchesSearch &&
        matchesCategory &&
        matchesType &&
        matchesRegion &&
        matchesDistrict
      );
    });
  }, [category, district, listingType, regency, search]);

  const totalPages = Math.max(1, Math.ceil(results.length / PAGE_SIZE));
  const visibleItems = results.slice(
    (page - 1) * PAGE_SIZE,
    page * PAGE_SIZE
  );

  const clearFilters = () => {
    setSearch("");
    setCategory("all");
    setListingType("all");
    setRegency("all");
    setDistrict("all");
    setPage(1);
  };

  const hasFilters =
    search.length > 0 ||
    category !== "all" ||
    listingType !== "all" ||
    regency !== "all" ||
    district !== "all";

  return (
    <main className="mx-auto w-full max-w-7xl px-4 pb-28 pt-8 sm:px-6 lg:px-8 lg:pb-16">
      <header className="mb-8 flex flex-col gap-5 border-b pb-7 md:flex-row md:items-end md:justify-between">
        <div className="max-w-2xl">
          <p className="text-muted-foreground text-sm font-medium">
            Marketplace material dan barang layak pakai
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
            Temukan barang yang masih punya nilai.
          </h1>
          <p className="text-muted-foreground mt-3 max-w-xl text-sm leading-6">
            Jelajahi material surplus dan barang yang dapat digunakan kembali
            dari pemasok di sekitar Bandung.
          </p>
        </div>
        <Badge variant="outline" className="w-fit shrink-0 font-normal">
          Pratinjau data demo
        </Badge>
      </header>

      <section aria-labelledby="catalog-heading">
        <form
          className="mb-5 flex w-full max-w-3xl items-center gap-2"
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            setPage(1);
          }}
        >
          <div className="relative min-w-0 flex-1">
            <Search
              className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
              aria-hidden="true"
            />
            <Input
              aria-label="Cari barang"
              className="h-11 pl-9"
              placeholder="Cari nama atau deskripsi barang"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
            />
          </div>
          <Button type="submit" className="h-11 px-5">
            Cari
          </Button>
        </form>

        <div className="mb-7 grid grid-cols-2 gap-2 md:grid-cols-4">
          <Select
            value={category}
            onValueChange={(value) => {
              setCategory(value);
              setPage(1);
            }}
          >
            <SelectTrigger aria-label="Filter kategori" className="w-full">
              <SelectValue placeholder="Kategori" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Semua kategori</SelectItem>
              {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={listingType}
            onValueChange={(value) => {
              setListingType(value);
              setPage(1);
            }}
          >
            <SelectTrigger aria-label="Filter jenis penawaran" className="w-full">
              <SelectValue placeholder="Jenis penawaran" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Berbayar dan gratis</SelectItem>
              <SelectItem value="paid">Berbayar</SelectItem>
              <SelectItem value="free">Gratis</SelectItem>
            </SelectContent>
          </Select>

          <Select
            value={regency}
            onValueChange={(value) => {
              setRegency(value);
              setDistrict("all");
              setPage(1);
            }}
          >
            <SelectTrigger aria-label="Filter kota atau kabupaten" className="w-full">
              <SelectValue placeholder="Kota/kabupaten" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Semua kota/kabupaten</SelectItem>
              {regions.map((name) => (
                <SelectItem key={name} value={name}>
                  {name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={district}
            disabled={districts.length === 0}
            onValueChange={(value) => {
              setDistrict(value);
              setPage(1);
            }}
          >
            <SelectTrigger aria-label="Filter kecamatan" className="w-full">
              <SelectValue placeholder="Kecamatan" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Semua kecamatan</SelectItem>
              {districts.map((name) => (
                <SelectItem key={name} value={name}>
                  {name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button
            type="button"
            variant="ghost"
            className="col-span-2 justify-start px-2 text-muted-foreground md:col-span-4"
            disabled={!hasFilters}
            onClick={clearFilters}
          >
            <X className="size-4" aria-hidden="true" />
            Hapus semua filter
          </Button>
        </div>

        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="catalog-heading" className="text-lg font-semibold">
              Barang tersedia
            </h2>
            <p className="text-muted-foreground mt-1 text-sm tabular-nums">
              {results.length} hasil pada data demo
            </p>
          </div>
          <p className="text-muted-foreground text-xs">Urutan: terbaru</p>
        </div>

        {visibleItems.length === 0 ? (
          <div className="flex min-h-64 flex-col items-center justify-center border-y py-14 text-center">
            <PackageSearch
              className="text-muted-foreground size-8"
              strokeWidth={1.5}
              aria-hidden="true"
            />
            <h3 className="mt-4 font-semibold">Tidak ada barang yang sesuai</h3>
            <p className="text-muted-foreground mt-1 max-w-sm text-sm">
              Coba kata kunci lain atau hapus sebagian filter.
            </p>
            <Button
              className="mt-4"
              variant="outline"
              onClick={clearFilters}
              disabled={!hasFilters}
            >
              Bersihkan pencarian
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 sm:gap-x-5 lg:grid-cols-4">
            {visibleItems.map((item) => (
              <Link
                key={item.id}
                href={`/listings/${item.id}`}
                className="group min-w-0"
              >
                <div className="bg-muted relative mb-3 flex aspect-[4/3] items-center justify-center overflow-hidden">
                  <PackageSearch
                    className="text-muted-foreground/70 size-9"
                    strokeWidth={1.25}
                    aria-hidden="true"
                  />
                  <span className="sr-only">
                    Foto barang belum tersedia pada data demo
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <Badge
                    variant="outline"
                    className="max-w-full truncate font-normal"
                  >
                    {item.listingType === "free"
                      ? "Gratis"
                      : CATEGORY_LABELS[item.category]}
                  </Badge>
                  <span className="text-muted-foreground shrink-0 text-[11px]">
                    Terverifikasi
                  </span>
                </div>
                <h3 className="mt-2 line-clamp-2 min-h-10 text-sm leading-5 font-medium group-hover:underline group-hover:underline-offset-4">
                  {item.title}
                </h3>
                <p className="mt-1 text-sm font-semibold tabular-nums">
                  {formatRupiah(item.pricePerUnit)}
                  {item.pricePerUnit !== null ? (
                    <span className="text-muted-foreground font-normal">
                      {" "}
                      / {item.unit}
                    </span>
                  ) : null}
                </p>
                <p className="text-muted-foreground mt-2 flex items-center gap-1 text-xs">
                  <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">
                    {item.districtName}, {item.regencyName}
                  </span>
                </p>
                <p className="text-muted-foreground mt-1 truncate text-xs">
                  {item.supplierName}
                </p>
              </Link>
            ))}
          </div>
        )}

        {results.length > PAGE_SIZE ? (
          <nav
            aria-label="Halaman katalog"
            className="mt-9 flex items-center justify-center gap-4 border-t pt-5"
          >
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => {
                setPage((current) => Math.max(1, current - 1));
              }}
            >
              Sebelumnya
            </Button>
            <span className="text-muted-foreground text-sm tabular-nums">
              {page} / {totalPages}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => {
                setPage((current) => Math.min(totalPages, current + 1));
              }}
            >
              Berikutnya
            </Button>
          </nav>
        ) : null}
      </section>
    </main>
  );
};
