import { MapPin } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

const EXPLORE_LINKS = [
  { href: "/#katalog-material", label: "Semua Material" },
  {
    href: "/?category=bahan_sisa_produksi#katalog-material",
    label: "Bahan Sisa Produksi",
  },
  {
    href: "/?category=barang_berlebih#katalog-material",
    label: "Barang Berlebih",
  },
  {
    href: "/?category=barang_bekas_layak_pakai#katalog-material",
    label: "Barang Bekas Layak Pakai",
  },
  { href: "/#katalog-bahan-makanan-sisa", label: "Bahan Makanan Sisa" },
] as const;

const SUPPLIER_LINKS = [
  { href: "/supplier/listings/new", label: "Jual / Bagikan Material" },
  { href: "/supplier/listings", label: "Kelola Listing Saya" },
  { href: "/supplier/orders", label: "Pesanan Masuk" },
  { href: "/profile", label: "Profil & Verifikasi" },
  { href: "/login", label: "Masuk" },
] as const;

const NAVIGATION_LINKS = [
  { href: "/", label: "Jelajah" },
  { href: "/orders", label: "Pesanan" },
  { href: "/free-requests", label: "Permintaan" },
] as const;

const CURRENT_YEAR = new Date().getFullYear();

export const SiteFooter = () => (
  <footer
    aria-label="Footer situs"
    className="border-border bg-muted/30 w-full border-t px-4 pt-10 pb-28 sm:px-6 sm:pt-12 sm:pb-10 lg:px-8"
  >
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-8">
      <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.4fr)_repeat(3,minmax(0,1fr))]">
        <div className="flex flex-col gap-3">
          <Link
            href="/"
            aria-label="Swith, ke beranda"
            className="flex h-8 w-fit items-center"
          >
            <Image
              src="/logo/02-swith-logo-horizontal.svg"
              alt="Swith"
              width={460}
              height={150}
              className="h-7 w-auto"
            />
          </Link>

          <p className="text-muted-foreground max-w-sm text-sm leading-relaxed">
            Platform ekonomi sirkular yang menghubungkan material surplus,
            barang layak pakai, dan bahan makanan sisa dari pemasok
            terverifikasi dengan kebutuhan produksi UMKM.
          </p>

          <p className="text-muted-foreground inline-flex items-center gap-1.5 text-xs font-medium">
            <MapPin className="text-primary size-3.5 shrink-0" aria-hidden />
            <span>Kota Bandung, Jawa Barat</span>
          </p>
        </div>

        <nav aria-label="Kategori jelajah" className="flex flex-col gap-3">
          <h2 className="text-foreground text-sm font-semibold">Jelajah</h2>
          <ul className="flex flex-col gap-2 text-sm">
            {EXPLORE_LINKS.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className="text-muted-foreground hover:text-foreground transition-colors"
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <nav aria-label="Pemasok dan akun" className="flex flex-col gap-3">
          <h2 className="text-foreground text-sm font-semibold">
            Pemasok &amp; Akun
          </h2>
          <ul className="flex flex-col gap-2 text-sm">
            {SUPPLIER_LINKS.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className="text-muted-foreground hover:text-foreground transition-colors"
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <nav aria-label="Navigasi footer" className="flex flex-col gap-3">
          <h2 className="text-foreground text-sm font-semibold">Navigasi</h2>
          <ul className="flex flex-col gap-2 text-sm">
            {NAVIGATION_LINKS.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className="text-muted-foreground hover:text-foreground transition-colors"
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>

      <div className="border-border text-muted-foreground flex flex-col gap-2 border-t pt-6 text-xs sm:flex-row sm:items-center sm:justify-between">
        <p>&copy; {CURRENT_YEAR} Swith. Seluruh hak cipta dilindungi.</p>
        <p>Ekonomi sirkular untuk UMKM &amp; pemasok Kota Bandung.</p>
      </div>
    </div>
  </footer>
);
