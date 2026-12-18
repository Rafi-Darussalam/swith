"use client";

import { AlertTriangle, Info, XCircle } from "lucide-react";

import { ProductDetailOne } from "@/components/product-detail-01";
import { Skeleton } from "@/components/skeleton";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

import { ListingDetailDemo } from "./_components/listing-detail-demo";

type CoverageStatus = "covered" | "partial" | "missing";

type CoverageItem = {
  component: string;
  baseStatus: CoverageStatus;
  demoStatus: CoverageStatus;
  note: string;
};

const COVERAGE_ITEMS: CoverageItem[] = [
  {
    component: "ListingGallery",
    baseStatus: "partial",
    demoStatus: "covered",
    note: "Thumbnail, prev/next, aria-label, object-contain, serta state loading skeleton, error gambar, dan retry.",
  },
  {
    component: "ListingSummary",
    baseStatus: "partial",
    demoStatus: "covered",
    note: "Nama, kategori, label Berbayar/Gratis, dan harga Rupiah per satuan atau label Gratis.",
  },
  {
    component: "ListingMetadata",
    baseStatus: "missing",
    demoStatus: "covered",
    note: "Deskripsi, stok, satuan, kecamatan, dan kota.",
  },
  {
    component: "SupplierSummary",
    baseStatus: "missing",
    demoStatus: "covered",
    note: "Nama usaha, jenis usaha, lokasi Pemasok, dan badge verifikasi.",
  },
  {
    component: "VerifiedBadge",
    baseStatus: "missing",
    demoStatus: "covered",
    note: "Tampil hanya bila nilai verifikasi dari server true; ada toggle simulasi.",
  },
  {
    component: "PaidOrderPanel",
    baseStatus: "partial",
    demoStatus: "covered",
    note: 'CTA "Pesan", state submit/sukses, serta error akses, harga berubah, stok kurang, kuota, dan jaringan.',
  },
  {
    component: "QuantitySelector",
    baseStatus: "partial",
    demoStatus: "covered",
    note: "Stepper dan input manual, dibatasi 1 sampai stok, menampilkan satuan, error validasi, dan disabled.",
  },
  {
    component: "PriceSummary",
    baseStatus: "missing",
    demoStatus: "covered",
    note: "Estimasi total Rupiah dari harga per satuan dikali jumlah.",
  },
  {
    component: "FreeRequestPanel",
    baseStatus: "missing",
    demoStatus: "covered",
    note: 'Jalur listing Gratis dengan CTA "Minta barang" dan informasi stok belum berkurang.',
  },
  {
    component: "FreeRequestForm",
    baseStatus: "missing",
    demoStatus: "covered",
    note: "Form pengajuan jumlah dan catatan berada di dalam FreeRequestPanel.",
  },
  {
    component: "RequestNoteField",
    baseStatus: "missing",
    demoStatus: "covered",
    note: "Memakai Textarea shadcn, batas 2-300 karakter, counter langsung, dan error validasi.",
  },
  {
    component: "ExistingRequestStatus",
    baseStatus: "missing",
    demoStatus: "covered",
    note: "State loading, error, cooldown, Menunggu, Disetujui, Ditolak, Dibatalkan, Kedaluwarsa, dan Dibatalkan Pemasok. Non-eligible dinonaktifkan.",
  },
  {
    component: "RequestContactAction",
    baseStatus: "missing",
    demoStatus: "covered",
    note: "Tombol wa.me hanya untuk status Disetujui, dengan state loading/available/error/revoked simulasi.",
  },
  {
    component: "ErrorAlert",
    baseStatus: "missing",
    demoStatus: "covered",
    note: "Alert destructive di dekat aksi dengan tombol retry, konfirmasi harga, atau muat ulang stok.",
  },
  {
    component: "StatusBadge",
    baseStatus: "missing",
    demoStatus: "covered",
    note: "RequestStatusBadge untuk status permintaan; StatusBadge shared tetap dipakai untuk status verifikasi.",
  },
  {
    component: "Skeleton",
    baseStatus: "missing",
    demoStatus: "covered",
    note: "Dipakai untuk loading galeri dan status permintaan.",
  },
  {
    component: "Toast",
    baseStatus: "missing",
    demoStatus: "covered",
    note: "Toast global untuk feedback sukses, info, dan simulasi redirect.",
  },
  {
    component: "Button",
    baseStatus: "covered",
    demoStatus: "covered",
    note: "Button shadcn dengan label sesuai jenis listing: Pesan atau Minta barang.",
  },
];

const STATUS_META: Record<
  CoverageStatus,
  {
    label: string;
    badgeVariant: "default" | "secondary" | "destructive";
  }
> = {
  covered: { label: "Sesuai", badgeVariant: "default" },
  partial: { label: "Sebagian", badgeVariant: "secondary" },
  missing: { label: "Belum ada", badgeVariant: "destructive" },
};

const countStatus = (
  statuses: CoverageStatus[],
  status: CoverageStatus,
): number => statuses.filter((item) => item === status).length;

const baseStatuses = COVERAGE_ITEMS.map((item) => item.baseStatus);
const demoStatuses = COVERAGE_ITEMS.map((item) => item.demoStatus);

const totalCount = COVERAGE_ITEMS.length;
const baseCoveredCount = countStatus(baseStatuses, "covered");
const basePartialCount = countStatus(baseStatuses, "partial");
const baseMissingCount = countStatus(baseStatuses, "missing");
const demoCoveredCount = countStatus(demoStatuses, "covered");
const demoPartialCount = countStatus(demoStatuses, "partial");
const demoMissingCount = countStatus(demoStatuses, "missing");

const baseFullPercent = Math.round((baseCoveredCount / totalCount) * 100);
const demoFullPercent = Math.round((demoCoveredCount / totalCount) * 100);

const ListingsDetailEtalasePage = () => {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-4 py-10">
      <header className="flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <Badge variant="secondary">Etalase Komponen</Badge>
          <Badge variant="outline">/listings/[id]</Badge>
        </div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Komponen Halaman Detail Listing
        </h1>
        <p className="text-muted-foreground text-sm">
          Pratinjau komponen registry commerCN <code>product-detail-01</code>,
          demo interaktif komponen yang melengkapi spesifikasi{" "}
          <code>pages/listings/detail.md</code>, dan audit cakupannya. Halaman
          route <code>/listings/[id]</code> yang sebenarnya belum dibuat.
        </p>
      </header>

      <section className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-medium">
              1. commerCN Product Detail 01
            </h2>
            <p className="text-muted-foreground text-sm">
              Komponen asli dari registry commerCN, ditampilkan apa adanya
              dengan data dummy T-shirt.
            </p>
          </div>
          <Badge variant="outline">Registry</Badge>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Instalasi</CardTitle>
            <CardDescription>
              Perintah yang dipakai untuk menambahkan komponen ke proyek.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <pre className="bg-muted overflow-x-auto rounded-lg p-3 text-xs">
              <code>
                pnpm dlx shadcn@latest add @commercn/product-detail-01
              </code>
            </pre>
            <Alert>
              <AlertTriangle className="size-4" aria-hidden="true" />
              <AlertTitle>Masih berupa komponen demo</AlertTitle>
              <AlertDescription>
                Data produk, gambar, harga USD, dan teks masih hardcoded di
                dalam komponen. Komponen ini dipakai sebagai basis visual, bukan
                implementasi final.
              </AlertDescription>
            </Alert>
          </CardContent>
        </Card>

        <Card className="overflow-hidden">
          <CardHeader>
            <CardTitle className="text-base">Live Preview</CardTitle>
            <CardDescription>
              Coba pilih thumbnail, panah gambar, ukuran, dan stepper jumlah.
            </CardDescription>
          </CardHeader>
          <CardContent className="border-t p-0">
            <ProductDetailOne />
          </CardContent>
        </Card>
      </section>

      <section className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-medium">
              2. Demo Komponen Pelengkap Spesifikasi
            </h2>
            <p className="text-muted-foreground text-sm">
              Komponen yang sebelumnya belum ada sudah ditambahkan di etalase
              ini, memakai komponen shared repo termasuk Textarea shadcn.
            </p>
          </div>
          <Badge>Etalase saja</Badge>
        </div>

        <ListingDetailDemo />

        <Alert>
          <Info className="size-4" aria-hidden="true" />
          <AlertTitle>Belum terhubung ke backend</AlertTitle>
          <AlertDescription>
            Semua aksi pada demo disimulasikan di sisi klien dengan data dummy.
            Mutasi, pengambilan status permintaan, dan kontak belum memanggil
            API maupun Server Action.
          </AlertDescription>
        </Alert>
      </section>

      <section className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-medium">
              3. Audit Cakupan Spesifikasi
            </h2>
            <p className="text-muted-foreground text-sm">
              Perbandingan 18 komponen pada bagian 10 spesifikasi{" "}
              <code>pages/listings/detail.md</code> antara komponen commerCN dan
              demo etalase.
            </p>
          </div>
          <Badge variant="outline">
            Demo {demoCoveredCount}/{totalCount} komponen
          </Badge>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">commerCN saja</CardTitle>
              <CardDescription>
                Cakupan penuh {baseFullPercent}% ({baseCoveredCount} dari{" "}
                {totalCount} komponen). {basePartialCount} sebagian dan{" "}
                {baseMissingCount} belum ada.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <div
                className="bg-muted h-2 w-full overflow-hidden rounded-full"
                role="progressbar"
                aria-label="Cakupan penuh komponen commerCN"
                aria-valuemin={0}
                aria-valuemax={totalCount}
                aria-valuenow={baseCoveredCount}
              >
                <div
                  className="bg-primary h-full rounded-full"
                  style={{ width: `${baseFullPercent}%` }}
                />
              </div>
              <p className="text-muted-foreground text-xs">
                {baseCoveredCount} sesuai penuh · {basePartialCount} sebagian ·{" "}
                {baseMissingCount} belum ada
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Demo etalase</CardTitle>
              <CardDescription>
                Cakupan visual {demoFullPercent}% ({demoCoveredCount} dari{" "}
                {totalCount} komponen). {demoPartialCount} sebagian dan{" "}
                {demoMissingCount} belum ada.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <div
                className="bg-muted h-2 w-full overflow-hidden rounded-full"
                role="progressbar"
                aria-label="Cakupan visual komponen demo etalase"
                aria-valuemin={0}
                aria-valuemax={totalCount}
                aria-valuenow={demoCoveredCount}
              >
                <div
                  className="bg-primary h-full rounded-full"
                  style={{ width: `${demoFullPercent}%` }}
                />
              </div>
              <p className="text-muted-foreground text-xs">
                {demoCoveredCount} sesuai penuh · {demoPartialCount} sebagian ·{" "}
                {demoMissingCount} belum ada
              </p>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Rincian per Komponen</CardTitle>
            <CardDescription>
              Status demo menilai tampilan dan state di etalase, bukan integrasi
              route nyata.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="bg-muted/60">
                  <tr>
                    <th className="px-3 py-2 font-medium">Komponen</th>
                    <th className="px-3 py-2 font-medium">commerCN</th>
                    <th className="px-3 py-2 font-medium">Demo etalase</th>
                    <th className="px-3 py-2 font-medium">Catatan</th>
                  </tr>
                </thead>
                <tbody>
                  {COVERAGE_ITEMS.map((item) => {
                    const baseMeta = STATUS_META[item.baseStatus];
                    const demoMeta = STATUS_META[item.demoStatus];
                    return (
                      <tr key={item.component} className="border-t align-top">
                        <td className="px-3 py-2 font-medium whitespace-nowrap">
                          {item.component}
                        </td>
                        <td className="px-3 py-2">
                          <Badge variant={baseMeta.badgeVariant}>
                            {baseMeta.label}
                          </Badge>
                        </td>
                        <td className="px-3 py-2">
                          <Badge variant={demoMeta.badgeVariant}>
                            {demoMeta.label}
                          </Badge>
                        </td>
                        <td className="text-muted-foreground px-3 py-2">
                          {item.note}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </section>

      <section className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-medium">4. Gap Teknis dan Keamanan</h2>
            <p className="text-muted-foreground text-sm">
              Hal di luar tampilan yang belum dipenuhi demo etalase.
            </p>
          </div>
          <Badge variant="destructive">Belum siap produksi</Badge>
        </div>

        <Card>
          <CardContent className="grid gap-3 pt-6 text-sm sm:grid-cols-2">
            <div className="flex items-start gap-2">
              <XCircle
                className="text-destructive mt-0.5 size-4 shrink-0"
                aria-hidden="true"
              />
              <span>
                Data masih dummy di komponen klien dan belum ada tipe data
                listing maupun Domain Service untuk RSC detail dan Pemasok.
              </span>
            </div>
            <div className="flex items-start gap-2">
              <XCircle
                className="text-destructive mt-0.5 size-4 shrink-0"
                aria-hidden="true"
              />
              <span>
                Foto belum diambil dari Public Bucket. Galeri demo masih memakai
                URL Unsplash yang diizinkan lewat <code>remotePatterns</code>.
              </span>
            </div>
            <div className="flex items-start gap-2">
              <XCircle
                className="text-destructive mt-0.5 size-4 shrink-0"
                aria-hidden="true"
              />
              <span>
                Belum ada Server Action <code>createOrderAction</code> dan{" "}
                <code>createFreeRequestAction</code>, invalidasi query, maupun
                redirect ke detail pesanan.
              </span>
            </div>
            <div className="flex items-start gap-2">
              <XCircle
                className="text-destructive mt-0.5 size-4 shrink-0"
                aria-hidden="true"
              />
              <span>
                Belum ada integrasi <code>GET /api/v1/me</code>,{" "}
                <code>my-request-status</code>, dan endpoint kontak setelah
                Disetujui.
              </span>
            </div>
            <div className="flex items-start gap-2">
              <XCircle
                className="text-destructive mt-0.5 size-4 shrink-0"
                aria-hidden="true"
              />
              <span>
                Implementasi nyata tetap harus tanpa pembacaan sesi di SSR
                publik, hanya menampilkan Pemasok whitelist, dan tanpa data
                WhatsApp atau bank di halaman publik.
              </span>
            </div>
            <div className="flex items-start gap-2">
              <XCircle
                className="text-destructive mt-0.5 size-4 shrink-0"
                aria-hidden="true"
              />
              <span>
                Demo juga memakai skeleton shared sederhana untuk mensimulasikan
                loading; belum ada loading state route atau error boundary.
              </span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Contoh Skeleton dan Status Verifikasi
            </CardTitle>
            <CardDescription>
              Komponen shared yang dipakai di demo maupun halaman lain.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="flex items-center gap-3 rounded-lg border p-3">
              <Skeleton shape="block" width={64} height={64} />
              <div className="flex flex-1 flex-col gap-2">
                <Skeleton shape="line" width="60%" height={14} />
                <Skeleton shape="line" width="80%" height={12} />
                <Skeleton shape="line" width="40%" height={12} />
              </div>
            </div>
          </CardContent>
        </Card>
      </section>
    </main>
  );
};

export default ListingsDetailEtalasePage;
