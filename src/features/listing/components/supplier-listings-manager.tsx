"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { PackagePlus, Pencil, Search } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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
import { formatRupiah, LISTING_STATUS_LABELS } from "@/features/listing/mock/demo-listings";
import type { DemoListingStatus } from "@/features/listing/mock/demo-listings";
import { MY_DEMO_LISTINGS } from "@/features/listing/mock/my-demo-listings";

const getStatusVariant = (status: DemoListingStatus) => {
  switch (status) {
    case "active":
      return "default";
    case "closed":
      return "secondary";
    case "out_of_stock":
      return "outline";
  }
};

export const SupplierListingsManager = () => {
  const [items, setItems] = useState(MY_DEMO_LISTINGS);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [confirmCloseId, setConfirmCloseId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const visibleItems = useMemo(() => {
    const term = search.trim().toLocaleLowerCase("id-ID");
    return items.filter((item) => {
      const matchesSearch =
        term.length === 0 ||
        item.title.toLocaleLowerCase("id-ID").includes(term);
      const matchesStatus =
        statusFilter === "all" || item.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [items, search, statusFilter]);

  const closeListing = (id: string) => {
    setItems((current) =>
      current.map((item) =>
        item.id === id ? { ...item, status: "closed" } : item
      )
    );
    setConfirmCloseId(null);
    setNotice(
      "Simulasi: postingan ditutup pada tampilan ini. Perubahan belum dikirim ke server."
    );
  };

  return (
    <main className="mx-auto w-full max-w-6xl px-4 pb-28 pt-8 sm:px-6 lg:px-8 lg:pb-16">
      <header className="mb-7 flex flex-col gap-4 border-b pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-muted-foreground text-sm font-medium">
            Area Pemasok
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
            Postingan barang
          </h1>
          <p className="text-muted-foreground mt-2 max-w-xl text-sm leading-6">
            Kelola barang yang sedang ditawarkan, perbarui stok, atau tutup
            postingan yang sudah tidak tersedia.
          </p>
        </div>
        <Button render={<Link href="/supplier/listings/new" />}>
          <PackagePlus className="size-4" aria-hidden="true" />
          Posting barang
        </Button>
      </header>

      <Alert className="mb-6">
        <AlertTitle>Mode pratinjau</AlertTitle>
        <AlertDescription>
          Daftar ini memakai data contoh. Edit dan tutup postingan hanya
          mengubah state lokal selama halaman terbuka; belum ada API E2 untuk
          menyimpan perubahan.
        </AlertDescription>
      </Alert>

      {notice !== null ? (
        <Alert className="mb-5">
          <AlertDescription>{notice}</AlertDescription>
        </Alert>
      ) : null}

      <div className="mb-5 flex flex-col gap-3 sm:flex-row">
        <div className="relative min-w-0 flex-1">
          <Search
            className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
            aria-hidden="true"
          />
          <Input
            aria-label="Cari postingan"
            className="pl-9"
            placeholder="Cari nama barang"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
            }}
          />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger aria-label="Filter status postingan" className="w-full sm:w-52">
            <SelectValue placeholder="Semua status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Semua status</SelectItem>
            <SelectItem value="active">Aktif</SelectItem>
            <SelectItem value="out_of_stock">Stok habis</SelectItem>
            <SelectItem value="closed">Ditutup</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold">Daftar postingan</h2>
        <p className="text-muted-foreground text-xs tabular-nums">
          {visibleItems.length} dari {items.length} data demo
        </p>
      </div>

      {visibleItems.length === 0 ? (
        <div className="border-y py-14 text-center">
          <p className="font-medium">Tidak ada postingan yang cocok</p>
          <p className="text-muted-foreground mt-1 text-sm">
            Ubah kata kunci atau filter status.
          </p>
          <Button
            className="mt-4"
            variant="outline"
            onClick={() => {
              setSearch("");
              setStatusFilter("all");
            }}
          >
            Hapus filter
          </Button>
        </div>
      ) : (
        <ul className="divide-y border-y">
          {visibleItems.map((item) => (
            <li key={item.id} className="py-4">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-medium">{item.title}</h3>
                    <Badge
                      variant={getStatusVariant(item.status)}
                    >
                      {LISTING_STATUS_LABELS[item.status]}
                    </Badge>
                  </div>
                  <p className="text-muted-foreground mt-1 text-sm">
                    {formatRupiah(item.pricePerUnit)}
                    {item.pricePerUnit !== null ? ` / ${item.unit}` : ""}
                    {" · "}
                    Stok {item.stockQuantity.toLocaleString("id-ID")}{" "}
                    {item.unit}
                  </p>
                  <p className="text-muted-foreground mt-1 text-xs">
                    {item.districtName}, {item.regencyName} · Diperbarui{" "}
                    {new Date(item.updatedAt).toLocaleDateString("id-ID", {
                      dateStyle: "medium",
                    })}
                  </p>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <Button
                    render={<Link href={`/supplier/listings/${item.id}/edit`} />}
                    size="sm"
                    variant="outline"
                  >
                    <Pencil className="size-3.5" aria-hidden="true" />
                    Edit
                  </Button>
                  {item.status !== "closed" ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setNotice(null);
                        setConfirmCloseId(
                          confirmCloseId === item.id ? null : item.id
                        );
                      }}
                    >
                      Tutup postingan
                    </Button>
                  ) : null}
                </div>
              </div>

              {confirmCloseId === item.id ? (
                <div className="mt-4 flex flex-col gap-3 border-l-2 pl-4 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-sm">
                    Tutup <strong>{item.title}</strong>? Barang akan
                    disembunyikan dari katalog publik.
                  </p>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => {
                        closeListing(item.id);
                      }}
                    >
                      Konfirmasi tutup
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setConfirmCloseId(null);
                      }}
                    >
                      Batal
                    </Button>
                  </div>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </main>
  );
};
