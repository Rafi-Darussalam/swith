import Link from "next/link";
import { ArrowLeft, BadgeCheck, MapPin, PackageSearch } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import type { DemoListing } from "@/features/listing/mock/demo-listings";
import {
  CATEGORY_LABELS,
  formatRupiah,
} from "@/features/listing/mock/demo-listings";

type ListingActionMode = "guest" | "requester" | "restricted";

export function PublicListingDetail({
  item,
  actionMode,
}: {
  item: DemoListing;
  actionMode: ListingActionMode;
}) {
  const actionLabel = item.listingType === "paid" ? "Pesan barang" : "Minta barang";
  const loginUrl =
    "/login?callbackUrl=" +
    encodeURIComponent("/listings/" + item.id);

  return (
    <main className="mx-auto w-full max-w-6xl px-4 pb-28 pt-7 sm:px-6 lg:px-8 lg:pb-16">
      <div className="mb-7 flex items-center justify-between gap-3">
        <Button
          render={<Link href="/listings" />}
          variant="ghost"
          className="-ml-3"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Kembali ke katalog
        </Button>
        <Badge variant="outline" className="font-normal">
          Data demo
        </Badge>
      </div>

      <div className="grid gap-9 md:grid-cols-[minmax(0,1.1fr)_minmax(320px,0.9fr)] md:gap-12">
        <section aria-label="Foto barang">
          <div className="bg-muted flex aspect-[4/3] items-center justify-center">
            <div className="text-muted-foreground flex flex-col items-center gap-3 text-center">
              <PackageSearch className="size-12" strokeWidth={1.25} />
              <p className="text-sm">Foto barang belum tersedia</p>
            </div>
          </div>
          <p className="text-muted-foreground mt-2 text-xs">
            Foto akan ditampilkan setelah pemasok mengunggah gambar barang.
          </p>
        </section>

        <section className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary">
              {item.listingType === "free" ? "Gratis" : "Berbayar"}
            </Badge>
            <span className="text-muted-foreground text-sm">
              {CATEGORY_LABELS[item.category]}
            </span>
          </div>

          <h1 className="mt-4 text-2xl font-semibold tracking-tight sm:text-3xl">
            {item.title}
          </h1>
          <p className="mt-4 text-2xl font-semibold tabular-nums">
            {formatRupiah(item.pricePerUnit)}
            {item.pricePerUnit !== null ? (
              <span className="text-muted-foreground text-sm font-normal">
                {" "}
                / {item.unit}
              </span>
            ) : null}
          </p>

          <div className="mt-6 grid grid-cols-2 gap-5 border-y py-5">
            <div>
              <p className="text-muted-foreground text-xs">Stok tersedia</p>
              <p className="mt-1 font-medium tabular-nums">
                {item.stockQuantity.toLocaleString("id-ID")} {item.unit}
              </p>
            </div>
            <div>
              <p className="text-muted-foreground text-xs">Lokasi barang</p>
              <p className="mt-1 font-medium">
                {item.districtName}, {item.regencyName}
              </p>
            </div>
          </div>

          <section className="py-6">
            <h2 className="font-semibold">Deskripsi barang</h2>
            <p className="text-muted-foreground mt-2 whitespace-pre-wrap text-sm leading-6">
              {item.description}
            </p>
          </section>

          <Separator />

          <section className="py-6" aria-labelledby="supplier-heading">
            <h2 id="supplier-heading" className="text-sm font-semibold">
              Informasi pemasok
            </h2>
            <div className="mt-4 flex items-start gap-3">
              <div className="bg-muted flex size-11 shrink-0 items-center justify-center">
                <span className="text-sm font-semibold" aria-hidden="true">
                  {item.supplierName.slice(0, 1).toLocaleUpperCase("id-ID")}
                </span>
              </div>
              <div className="min-w-0">
                <p className="font-medium">{item.supplierName}</p>
                <p className="text-muted-foreground mt-0.5 text-sm">
                  {item.supplierType}
                </p>
                <p className="text-primary mt-2 inline-flex items-center gap-1.5 text-xs font-medium">
                  <BadgeCheck className="size-4" aria-hidden="true" />
                  Pemasok terverifikasi
                </p>
              </div>
            </div>
            <p className="text-muted-foreground mt-4 flex items-center gap-2 text-sm">
              <MapPin className="size-4 shrink-0" aria-hidden="true" />
              {item.districtName}, {item.regencyName}
            </p>
          </section>

          <Separator />

          <section className="pt-6" aria-label="Aksi barang">
            {actionMode === "guest" ? (
              <Button
                render={<Link href={loginUrl} />}
                className="w-full sm:w-auto"
              >
                {actionLabel}
              </Button>
            ) : (
              <Button className="w-full sm:w-auto" disabled>
                {actionLabel}
              </Button>
            )}
            <p className="text-muted-foreground mt-3 text-xs leading-5">
              {actionMode === "guest"
                ? "Masuk atau daftar sebagai Peminta untuk melanjutkan."
                : actionMode === "requester"
                  ? "Alur transaksi E4/E5 belum terintegrasi. Tombol ini belum mengirim pesanan atau permintaan."
                  : "Aksi ini hanya tersedia untuk akun Peminta."}
            </p>
          </section>

          <p className="text-muted-foreground mt-6 border-t pt-4 text-xs leading-5">
            Data ini hanya untuk pratinjau antarmuka. Informasi kontak dan
            dokumen verifikasi tidak ditampilkan di halaman publik.
          </p>
        </section>
      </div>
    </main>
  );
}
