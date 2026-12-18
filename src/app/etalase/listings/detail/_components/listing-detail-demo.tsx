"use client";

import {
  AlertCircle,
  AlertTriangle,
  BadgeCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Info,
  Loader2,
  Lock,
  MapPin,
  MessageCircle,
  Minus,
  PackageOpen,
  Plus,
  RefreshCw,
  Store,
} from "lucide-react";
import Image from "next/image";
import * as React from "react";

import { Skeleton } from "@/components/skeleton";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";

export type ListingType = "paid" | "free";
type ViewerRole = "guest" | "incomplete" | "eligible" | "supplier" | "admin";
type SupplierVerification = "verified" | "unverified";

type PaidScenario =
  | "normal"
  | "price_changed"
  | "stock_insufficient"
  | "quota_exceeded"
  | "forbidden"
  | "network";

type FreeScenario =
  "normal" | "quota_exceeded" | "cooldown" | "stock_conflict" | "network";

export type RequestStatus =
  | "Menunggu"
  | "Disetujui"
  | "Ditolak"
  | "Dibatalkan"
  | "Kedaluwarsa"
  | "Dibatalkan Pemasok";

type ExistingStatusOption =
  "none" | "loading" | "error" | "cooldown" | RequestStatus;

type PaidErrorKey =
  | "guest"
  | "incomplete"
  | "forbidden"
  | "price_changed"
  | "stock_insufficient"
  | "quota_exceeded"
  | "network";

type FreeErrorKey =
  | "guest"
  | "incomplete"
  | "forbidden"
  | "quota_exceeded"
  | "cooldown"
  | "stock_conflict"
  | "network";

type GalleryMode = "ready" | "loading" | "error";

const DEMO_PHOTOS = [
  "https://images.unsplash.com/photo-1521572267360-ee0c2909d518?auto=format&fit=crop&w=1200&q=80",
  "https://images.unsplash.com/photo-1523381210434-271e8be1f52b?auto=format&fit=crop&w=1200&q=80",
  "https://images.unsplash.com/photo-1576566588028-4147f3842f27?auto=format&fit=crop&w=1200&q=80",
  "https://images.unsplash.com/photo-1583743814966-8936f5b7be1a?auto=format&fit=crop&w=1200&q=80",
];

const DEMO_LISTING = {
  name: "Kaos Katun Preloved Grade A",
  category: "Pakaian",
  description:
    "Kaos katun preloved layak pakai, sudah dicuci bersih dan disortir. Cocok untuk kebutuhan harian atau bahan daur ulang.",
  unit: "pcs",
  stock: 40,
  unitPrice: 15000,
  latestPrice: 18000,
  latestStock: 8,
  supplierName: "CV Mitra Sandang",
  supplierType: "Pengumpul",
  district: "Kec. Tembalang",
  city: "Kota Semarang",
} as const;

const DEMO_WHATSAPP_URL = `https://wa.me/6281234567890?text=${encodeURIComponent(
  "Halo, saya ingin mengambil barang gratis dari Swith.",
)}`;

const NOTE_MIN_LENGTH = 2;
const NOTE_MAX_LENGTH = 300;
const DIGITS_ONLY = /^\d+$/;

const rupiahFormatter = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

const formatRupiah = (amount: number): string => rupiahFormatter.format(amount);

const showRedirectToast = (path: string) => {
  toast.add({
    title: `Redirect ke ${path}`,
    description:
      "Simulasi navigasi. Di aplikasi nyata pengunjung diarahkan dengan callback internal yang aman.",
    type: "info",
  });
};

const useMutationTimer = (): ((callback: () => void) => void) => {
  const [pendingTask, setPendingTask] = React.useState<(() => void) | null>(
    null,
  );

  React.useEffect(() => {
    if (pendingTask === null) {
      return;
    }
    const timeout = window.setTimeout(() => {
      setPendingTask(null);
      pendingTask();
    }, 600);
    return () => {
      window.clearTimeout(timeout);
    };
  }, [pendingTask]);

  return (callback: () => void) => {
    setPendingTask(() => callback);
  };
};

type QuantityValidation = {
  value: number | null;
  error: string | null;
};

const validateQuantity = (
  rawValue: string,
  stock: number,
  unit: string,
): QuantityValidation => {
  const trimmed = rawValue.trim();
  if (trimmed.length === 0) {
    return { value: null, error: "Jumlah wajib diisi." };
  }
  if (!DIGITS_ONLY.test(trimmed)) {
    return { value: null, error: "Masukkan bilangan bulat positif." };
  }
  const parsed = Number.parseInt(trimmed, 10);
  if (parsed < 1) {
    return { value: null, error: `Jumlah minimal 1 ${unit}.` };
  }
  if (parsed > stock) {
    return { value: null, error: `Jumlah maksimal ${stock} ${unit}.` };
  }
  return { value: parsed, error: null };
};

const validateNote = (value: string): string | null => {
  if (value.length > NOTE_MAX_LENGTH) {
    return `Catatan maksimal ${NOTE_MAX_LENGTH} karakter.`;
  }
  const trimmed = value.trim();
  if (trimmed.length > 0 && trimmed.length < NOTE_MIN_LENGTH) {
    return `Catatan minimal ${NOTE_MIN_LENGTH} karakter atau kosongkan.`;
  }
  return null;
};

type SegmentedOption<T extends string> = {
  value: T;
  label: string;
};

type SegmentedControlProps<T extends string> = {
  label: string;
  value: T;
  options: ReadonlyArray<SegmentedOption<T>>;
  onChange: (value: T) => void;
};

const SegmentedControl = <T extends string>({
  label,
  value,
  options,
  onChange,
}: SegmentedControlProps<T>) => (
  <div className="flex flex-col gap-1.5">
    <span className="text-muted-foreground text-xs font-medium">{label}</span>
    <div
      role="group"
      aria-label={label}
      className="flex flex-wrap gap-1 rounded-lg border p-1"
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Button
            key={option.value}
            type="button"
            size="xs"
            variant={active ? "default" : "ghost"}
            aria-pressed={active}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </Button>
        );
      })}
    </div>
  </div>
);

type ErrorAlertProps = {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
};

export const ErrorAlert = ({
  title,
  description,
  actionLabel,
  onAction,
}: ErrorAlertProps) => (
  <Alert variant="destructive">
    <AlertCircle className="size-4" aria-hidden="true" />
    <AlertTitle>{title}</AlertTitle>
    <AlertDescription
      className={
        actionLabel
          ? "flex flex-wrap items-center justify-between gap-3"
          : undefined
      }
    >
      <span>{description}</span>
      {actionLabel && onAction ? (
        <Button type="button" size="sm" variant="outline" onClick={onAction}>
          {actionLabel}
        </Button>
      ) : null}
    </AlertDescription>
  </Alert>
);

export const VerifiedBadge = ({ isVerified }: { isVerified: boolean }) => {
  if (!isVerified) {
    return null;
  }
  return (
    <Badge variant="outline" className="shrink-0 gap-1">
      <BadgeCheck className="text-primary size-3" aria-hidden="true" />
      Terverifikasi
    </Badge>
  );
};

const GALLERY_MODE_OPTIONS: ReadonlyArray<SegmentedOption<GalleryMode>> = [
  { value: "ready", label: "Siap" },
  { value: "loading", label: "Memuat" },
  { value: "error", label: "Gagal dimuat" },
];

type ListingGalleryProps = {
  images: readonly string[];
  name: string;
  showStateControl?: boolean;
};

export const ListingGallery = ({
  images,
  name,
  showStateControl = true,
}: ListingGalleryProps) => {
  const [activeIndex, setActiveIndex] = React.useState(0);
  const [mode, setMode] = React.useState<GalleryMode>("ready");
  const [retryCount, setRetryCount] = React.useState(0);
  const activeImage = images[activeIndex] ?? images[0];

  const handleSelect = (index: number) => {
    setActiveIndex(index);
    setMode("ready");
  };

  const goPrevious = () => {
    setActiveIndex((prev) => (prev === 0 ? images.length - 1 : prev - 1));
    setMode("ready");
  };

  const goNext = () => {
    setActiveIndex((prev) => (prev === images.length - 1 ? 0 : prev + 1));
    setMode("ready");
  };

  const handleImageError = () => {
    setMode("error");
  };

  const handleRetry = () => {
    setRetryCount((prev) => prev + 1);
    setMode("ready");
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="bg-muted relative aspect-square w-full overflow-hidden rounded-xl border">
        {mode === "loading" ? (
          <div
            role="status"
            aria-busy="true"
            className="flex h-full w-full flex-col items-center justify-center gap-3"
          >
            <Skeleton
              shape="block"
              width="100%"
              height="100%"
              className="absolute inset-0 rounded-none"
            />
            <span className="sr-only">Memuat foto barang...</span>
          </div>
        ) : null}
        {mode === "error" ? (
          <div
            role="alert"
            className="flex h-full w-full flex-col items-center justify-center gap-2 p-6 text-center"
          >
            <AlertTriangle
              className="text-muted-foreground size-8"
              aria-hidden="true"
            />
            <p className="text-sm font-medium">Foto barang gagal dimuat</p>
            <p className="text-muted-foreground text-xs">
              Gambar utama belum dapat ditampilkan. Coba muat ulang.
            </p>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleRetry}
            >
              <RefreshCw className="size-3.5" aria-hidden="true" />
              Muat ulang foto
            </Button>
          </div>
        ) : null}
        {mode === "ready" ? (
          activeImage ? (
            <>
              <Image
                key={`${activeImage}-${retryCount}`}
                src={activeImage}
                alt={`${name} - foto ${activeIndex + 1}`}
                fill
                sizes="(min-width: 1024px) 480px, 100vw"
                className="object-contain"
                onError={handleImageError}
              />
              <Button
                type="button"
                variant="secondary"
                size="icon-sm"
                className="absolute top-1/2 left-3 -translate-y-1/2"
                aria-label="Foto sebelumnya"
                onClick={goPrevious}
              >
                <ChevronLeft className="size-4" aria-hidden="true" />
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="icon-sm"
                className="absolute top-1/2 right-3 -translate-y-1/2"
                aria-label="Foto berikutnya"
                onClick={goNext}
              >
                <ChevronRight className="size-4" aria-hidden="true" />
              </Button>
            </>
          ) : (
            <div
              role="img"
              aria-label={`Foto ${name} belum tersedia`}
              className="text-muted-foreground flex h-full w-full flex-col items-center justify-center gap-2"
            >
              <PackageOpen className="size-8" aria-hidden="true" />
              <span className="text-sm">Foto belum tersedia</span>
            </div>
          )
        ) : null}
      </div>
      <div className="flex items-center justify-between gap-2">
        <div className="flex gap-2">
          {images.map((image, index) => (
            <button
              key={image}
              type="button"
              onClick={() => handleSelect(index)}
              aria-label={`Lihat foto ${index + 1}`}
              aria-current={index === activeIndex ? "true" : undefined}
              className={cn(
                "bg-muted relative size-16 overflow-hidden rounded-lg border-2",
                index === activeIndex ? "border-primary" : "border-transparent",
              )}
            >
              <Image
                src={image}
                alt=""
                fill
                sizes="64px"
                className="object-cover"
              />
            </button>
          ))}
        </div>
        <span className="text-muted-foreground text-xs">
          {images.length === 0 ? 0 : activeIndex + 1} / {images.length}
        </span>
      </div>
      {showStateControl ? (
        <SegmentedControl
          label="Simulasi state galeri"
          value={mode}
          options={GALLERY_MODE_OPTIONS}
          onChange={setMode}
        />
      ) : null}
    </div>
  );
};

type ListingSummaryProps = {
  listingType: ListingType;
  name: string;
  category: string;
  unit: string;
  unitPrice: number | null;
};

export const ListingSummary = ({
  listingType,
  name,
  category,
  unit,
  unitPrice,
}: ListingSummaryProps) => {
  const isPaid = listingType === "paid";
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={isPaid ? "default" : "secondary"}>
          {isPaid ? "Berbayar" : "Gratis"}
        </Badge>
        <Badge variant="outline">{category}</Badge>
      </div>
      <h2 className="text-xl font-semibold tracking-tight">{name}</h2>
      {isPaid && unitPrice !== null ? (
        <p className="text-2xl font-bold tracking-tight">
          {formatRupiah(unitPrice)}
          <span className="text-muted-foreground text-sm font-normal">
            /{unit}
          </span>
        </p>
      ) : (
        <p className="text-2xl font-bold tracking-tight">Gratis</p>
      )}
    </div>
  );
};

type ListingMetadataProps = {
  description: string;
  stock: number;
  unit: string;
  district: string;
  city: string;
};

export const ListingMetadata = ({
  description,
  stock,
  unit,
  district,
  city,
}: ListingMetadataProps) => (
  <div className="flex flex-col gap-3 text-sm">
    <p className="text-muted-foreground leading-relaxed">{description}</p>
    <div className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1">
      <span className="flex items-center gap-1.5">
        <PackageOpen className="size-3.5" aria-hidden="true" />
        Stok: {stock} {unit}
      </span>
      <span className="flex items-center gap-1.5">
        <MapPin className="size-3.5" aria-hidden="true" />
        {district}, {city}
      </span>
    </div>
  </div>
);

type SupplierSummaryProps = {
  name: string;
  supplierType: string;
  district: string;
  city: string;
  isVerified: boolean;
};

export const SupplierSummary = ({
  name,
  supplierType,
  district,
  city,
  isVerified,
}: SupplierSummaryProps) => (
  <div className="flex items-start justify-between gap-3 rounded-lg border p-3">
    <div className="flex flex-col gap-1">
      <span className="flex items-center gap-2 text-sm font-medium">
        <Store className="size-4" aria-hidden="true" />
        {name}
      </span>
      <span className="text-muted-foreground text-xs">
        Jenis usaha: {supplierType} · {district}, {city}
      </span>
    </div>
    <VerifiedBadge isVerified={isVerified} />
  </div>
);

type QuantitySelectorProps = {
  id: string;
  value: string;
  unit: string;
  stock: number;
  disabled?: boolean;
  error?: string | null;
  onChange: (value: string) => void;
};

export const QuantitySelector = ({
  id,
  value,
  unit,
  stock,
  disabled = false,
  error,
  onChange,
}: QuantitySelectorProps) => {
  const errorId = `${id}-error`;
  const parsedValue = Number.parseInt(value, 10);
  const currentValue = Number.isNaN(parsedValue)
    ? 1
    : Math.min(Math.max(parsedValue, 1), stock);

  const decrement = () => {
    onChange(String(Math.max(currentValue - 1, 1)));
  };

  const increment = () => {
    onChange(String(Math.min(currentValue + 1, stock)));
  };

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor={id}>Jumlah</Label>
        <span className="text-muted-foreground text-xs">
          Maks. {stock} {unit}
        </span>
      </div>
      <div className="flex items-center gap-2">
        <div className="flex items-center rounded-lg border">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Kurangi jumlah"
            disabled={disabled || currentValue <= 1}
            onClick={decrement}
          >
            <Minus className="size-4" aria-hidden="true" />
          </Button>
          <input
            id={id}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            value={value}
            disabled={disabled}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            onChange={(event) => onChange(event.target.value)}
            className="focus-visible:ring-ring/50 h-9 w-14 min-w-0 border-x bg-transparent text-center text-sm font-medium outline-none focus-visible:ring-2 disabled:opacity-50"
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Tambah jumlah"
            disabled={disabled || currentValue >= stock}
            onClick={increment}
          >
            <Plus className="size-4" aria-hidden="true" />
          </Button>
        </div>
        <span className="text-muted-foreground text-sm">{unit}</span>
      </div>
      {error ? (
        <p id={errorId} className="text-destructive text-xs" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
};

type PriceSummaryProps = {
  unitPrice: number;
  quantity: number | null;
  unit: string;
};

export const PriceSummary = ({
  unitPrice,
  quantity,
  unit,
}: PriceSummaryProps) => {
  const total = quantity === null ? null : unitPrice * quantity;
  return (
    <div
      aria-live="polite"
      className="bg-muted/40 flex flex-col gap-1.5 rounded-lg border p-3 text-sm"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-muted-foreground">Harga satuan</span>
        <span>
          {formatRupiah(unitPrice)}/{unit}
        </span>
      </div>
      <div className="flex items-center justify-between gap-2">
        <span className="text-muted-foreground">Jumlah</span>
        <span>{quantity === null ? "—" : `${quantity} ${unit}`}</span>
      </div>
      <div className="flex items-center justify-between gap-2 border-t pt-1.5 font-semibold">
        <span>Estimasi total</span>
        <span>{total === null ? "—" : formatRupiah(total)}</span>
      </div>
    </div>
  );
};

type PaidErrorAction =
  "login" | "profile" | "confirm_price" | "reload_stock" | "retry";

type PaidErrorAlertConfig = {
  title: string;
  description: string;
  actionLabel?: string;
  action?: PaidErrorAction;
};

type PaidErrorAlertParams = {
  errorKey: PaidErrorKey | null;
  unitPrice: number;
  unit: string;
};

const buildPaidErrorAlert = ({
  errorKey,
  unitPrice,
  unit,
}: PaidErrorAlertParams): PaidErrorAlertConfig | null => {
  if (errorKey === null) {
    return null;
  }
  if (errorKey === "guest") {
    return {
      title: "Masuk terlebih dahulu",
      description:
        "Pengunjung diarahkan ke /login dengan callback internal yang aman sebelum memesan.",
      actionLabel: "Ke /login",
      action: "login",
    };
  }
  if (errorKey === "incomplete") {
    return {
      title: "Profil belum lengkap",
      description:
        "Lengkapi profil di /profile terlebih dahulu. Pesanan tidak dikirim ulang otomatis setelah profil dilengkapi.",
      actionLabel: "Ke /profile",
      action: "profile",
    };
  }
  if (errorKey === "forbidden") {
    return {
      title: "Aksi tidak diizinkan",
      description:
        "Hanya Peminta dengan profil lengkap yang dapat membuat pesanan.",
    };
  }
  if (errorKey === "price_changed") {
    return {
      title: "Harga berubah",
      description: `Harga terbaru ${formatRupiah(DEMO_LISTING.latestPrice)}/${unit}, bukan ${formatRupiah(unitPrice)}/${unit}. Periksa ulang lalu konfirmasi pesanan.`,
      actionLabel: "Konfirmasi harga baru",
      action: "confirm_price",
    };
  }
  if (errorKey === "stock_insufficient") {
    return {
      title: "Stok tidak mencukupi",
      description: `Stok terbaru tinggal ${DEMO_LISTING.latestStock} ${unit}. Muat ulang data lalu sesuaikan jumlah sebelum memesan.`,
      actionLabel: "Muat ulang stok",
      action: "reload_stock",
    };
  }
  if (errorKey === "quota_exceeded") {
    return {
      title: "Batas pesanan tercapai",
      description:
        "Kuota pesanan aktif kamu sudah habis. Selesaikan pesanan lain atau coba lagi nanti.",
    };
  }
  return {
    title: "Gangguan jaringan",
    description:
      "Server tidak dapat dihubungi dan pesanan belum dibuat. Periksa koneksi lalu coba lagi.",
    actionLabel: "Coba lagi",
    action: "retry",
  };
};

type PaidOrderPanelProps = {
  viewer: ViewerRole;
  scenario: PaidScenario;
  unitPrice: number;
  stock: number;
  unit: string;
  onConfirmPrice: () => void;
  onReloadStock: () => void;
};

const PaidOrderPanel = ({
  viewer,
  scenario,
  unitPrice,
  stock,
  unit,
  onConfirmPrice,
  onReloadStock,
}: PaidOrderPanelProps) => {
  const [quantityInput, setQuantityInput] = React.useState("1");
  const [quantityError, setQuantityError] = React.useState<string | null>(null);
  const [errorKey, setErrorKey] = React.useState<PaidErrorKey | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [success, setSuccess] = React.useState(false);
  const scheduleMutation = useMutationTimer();

  const quantityCheck = validateQuantity(quantityInput, stock, unit);
  const parsedQuantity = quantityCheck.error ? null : quantityCheck.value;

  const finishMutation = (finalize: () => void) => {
    scheduleMutation(() => {
      setSubmitting(false);
      finalize();
    });
  };

  const handleQuantityChange = (value: string) => {
    setQuantityInput(value);
    setQuantityError(null);
    setErrorKey(null);
    setSuccess(false);
  };

  const handleSubmit = () => {
    if (submitting) {
      return;
    }
    setSuccess(false);
    setErrorKey(null);

    const validation = validateQuantity(quantityInput, stock, unit);
    setQuantityError(validation.error);
    if (validation.error || validation.value === null) {
      return;
    }

    if (viewer === "guest") {
      setErrorKey("guest");
      return;
    }
    if (viewer === "incomplete") {
      setErrorKey("incomplete");
      return;
    }
    if (viewer === "supplier" || viewer === "admin") {
      setErrorKey("forbidden");
      return;
    }

    setSubmitting(true);
    finishMutation(() => {
      const priceResolved =
        scenario === "price_changed" && unitPrice === DEMO_LISTING.latestPrice;
      const stockResolved =
        scenario === "stock_insufficient" && stock === DEMO_LISTING.latestStock;
      const effectiveScenario: PaidScenario =
        priceResolved || stockResolved ? "normal" : scenario;

      if (effectiveScenario === "normal") {
        setSuccess(true);
        toast.add({
          title: "Pesanan berhasil dibuat",
          description:
            "Di aplikasi nyata pengguna diarahkan ke halaman detail pesanan.",
          type: "success",
        });
        return;
      }
      if (effectiveScenario === "price_changed") {
        setErrorKey("price_changed");
        return;
      }
      if (effectiveScenario === "stock_insufficient") {
        setErrorKey("stock_insufficient");
        return;
      }
      if (effectiveScenario === "quota_exceeded") {
        setErrorKey("quota_exceeded");
        return;
      }
      if (effectiveScenario === "forbidden") {
        setErrorKey("forbidden");
        return;
      }
      setErrorKey("network");
    });
  };

  const handleConfirmPrice = () => {
    onConfirmPrice();
    setErrorKey(null);
    toast.add({
      title: "Harga dikonfirmasi",
      description: `Harga diperbarui ke ${formatRupiah(DEMO_LISTING.latestPrice)}/${unit}. Tekan Pesan untuk membuat pesanan.`,
      type: "info",
    });
  };

  const handleReloadStock = () => {
    onReloadStock();
    const parsed = Number.parseInt(quantityInput, 10);
    if (!Number.isNaN(parsed) && parsed > DEMO_LISTING.latestStock) {
      setQuantityInput(String(DEMO_LISTING.latestStock));
    }
    setQuantityError(null);
    setErrorKey(null);
    toast.add({
      title: "Stok diperbarui",
      description: `Stok terbaru ${DEMO_LISTING.latestStock} ${unit}. Jumlah sudah disesuaikan bila melebihi stok.`,
      type: "info",
    });
  };

  const errorAlert = buildPaidErrorAlert({
    errorKey,
    unitPrice,
    unit,
  });
  let errorAction: (() => void) | undefined;
  if (errorAlert?.action === "login") {
    errorAction = () => showRedirectToast("/login");
  } else if (errorAlert?.action === "profile") {
    errorAction = () => showRedirectToast("/profile");
  } else if (errorAlert?.action === "confirm_price") {
    errorAction = handleConfirmPrice;
  } else if (errorAlert?.action === "reload_stock") {
    errorAction = handleReloadStock;
  } else if (errorAlert?.action === "retry") {
    errorAction = handleSubmit;
  }

  return (
    <div className="flex flex-col gap-4 rounded-xl border p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold">Pesan Barang</h3>
          <p className="text-muted-foreground text-xs">
            Pemesanan awal barang berbayar.
          </p>
        </div>
        <Badge variant="outline">Berbayar</Badge>
      </div>
      <QuantitySelector
        id="paid-quantity"
        value={quantityInput}
        unit={unit}
        stock={stock}
        disabled={submitting}
        error={quantityError}
        onChange={handleQuantityChange}
      />
      <PriceSummary
        unitPrice={unitPrice}
        quantity={parsedQuantity}
        unit={unit}
      />
      {errorAlert ? (
        <ErrorAlert
          title={errorAlert.title}
          description={errorAlert.description}
          actionLabel={errorAlert.actionLabel}
          onAction={errorAction}
        />
      ) : null}
      {success ? (
        <Alert>
          <CheckCircle2 className="size-4" aria-hidden="true" />
          <AlertTitle>Pesanan berhasil dibuat</AlertTitle>
          <AlertDescription>
            Di aplikasi nyata pengguna diarahkan ke halaman detail pesanan. Data
            listing dan pesanan di-invalidate setelah mutasi berhasil.
          </AlertDescription>
        </Alert>
      ) : null}
      <Button
        type="button"
        className="w-full"
        disabled={submitting}
        onClick={handleSubmit}
      >
        {submitting ? (
          <>
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            Memproses pesanan...
          </>
        ) : (
          "Pesan"
        )}
      </Button>
      <p className="text-muted-foreground text-xs">
        Harga final selalu dihitung server. UI mengirim expectedUnitPrice
        sebagai pembanding.
      </p>
    </div>
  );
};

type RequestNoteFieldProps = {
  id: string;
  value: string;
  error: string | null;
  disabled?: boolean;
  onChange: (value: string) => void;
};

export const RequestNoteField = ({
  id,
  value,
  error,
  disabled = false,
  onChange,
}: RequestNoteFieldProps) => {
  const errorId = `${id}-error`;
  const counterId = `${id}-counter`;
  const counterClassName =
    value.length > NOTE_MAX_LENGTH
      ? "text-destructive"
      : "text-muted-foreground";

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor={id}>Catatan untuk Pemasok (opsional)</Label>
        <span id={counterId} className={cn("text-xs", counterClassName)}>
          {value.length}/{NOTE_MAX_LENGTH}
        </span>
      </div>
      <Textarea
        id={id}
        value={value}
        disabled={disabled}
        rows={3}
        placeholder="Contoh: Bisa diambil sore hari."
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${errorId} ${counterId}` : counterId}
        onChange={(event) => onChange(event.target.value)}
        className="min-h-20"
      />
      {error ? (
        <p id={errorId} className="text-destructive text-xs" role="alert">
          {error}
        </p>
      ) : (
        <p className="text-muted-foreground text-xs">
          Kosongkan atau isi 2–300 karakter. Ditampilkan sebagai teks biasa.
        </p>
      )}
    </div>
  );
};

const REQUEST_STATUS_VARIANTS: Record<
  RequestStatus,
  "default" | "secondary" | "destructive" | "outline"
> = {
  Menunggu: "secondary",
  Disetujui: "default",
  Ditolak: "destructive",
  Dibatalkan: "outline",
  Kedaluwarsa: "outline",
  "Dibatalkan Pemasok": "destructive",
};

const REQUEST_STATUS_DESCRIPTION: Record<RequestStatus, string> = {
  Menunggu:
    "Permintaan sedang menunggu keputusan Pemasok. Stok belum berkurang.",
  Disetujui:
    "Permintaan disetujui. Stok sudah dikurangi dan kontak Pemasok dapat diambil.",
  Ditolak:
    "Permintaan ditolak oleh Pemasok. Kamu dapat mengajukan permintaan baru.",
  Dibatalkan:
    "Permintaan dibatalkan olehmu. Kamu dapat mengajukan permintaan baru.",
  Kedaluwarsa:
    "Permintaan kedaluwarsa sebelum diproses. Kamu dapat mengajukan permintaan baru.",
  "Dibatalkan Pemasok":
    "Persetujuan dibatalkan oleh Pemasok. Kontak tidak lagi tersedia.",
};

export const RequestStatusBadge = ({ status }: { status: RequestStatus }) => (
  <Badge variant={REQUEST_STATUS_VARIANTS[status]}>{status}</Badge>
);

type ContactMode = "available" | "error";
type ContactState = "idle" | "loading" | "available" | "error" | "revoked";

const CONTACT_MODE_OPTIONS: ReadonlyArray<SegmentedOption<ContactMode>> = [
  { value: "available", label: "Kontak tersedia" },
  { value: "error", label: "Gagal ambil kontak" },
];

const RequestContactAction = () => {
  const [contactMode, setContactMode] =
    React.useState<ContactMode>("available");
  const [contactState, setContactState] = React.useState<ContactState>("idle");
  const scheduleMutation = useMutationTimer();

  const handleFetch = () => {
    setContactState("loading");
    scheduleMutation(() => {
      setContactState(contactMode === "error" ? "error" : "available");
    });
  };

  const handleModeChange = (value: ContactMode) => {
    setContactMode(value);
    if (contactState === "available" || contactState === "error") {
      setContactState("idle");
    }
  };

  return (
    <div className="flex flex-col gap-2 border-t pt-3">
      <SegmentedControl
        label="Simulasi respons kontak"
        value={contactMode}
        options={CONTACT_MODE_OPTIONS}
        onChange={handleModeChange}
      />
      {contactState === "idle" ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-muted-foreground flex items-center gap-1.5 text-xs">
            <Lock className="size-3.5" aria-hidden="true" />
            Kontak hanya diambil setelah status Disetujui.
          </span>
          <Button type="button" size="sm" onClick={handleFetch}>
            <MessageCircle className="size-3.5" aria-hidden="true" />
            Ambil kontak WhatsApp
          </Button>
        </div>
      ) : null}
      {contactState === "loading" ? (
        <Button type="button" size="sm" disabled>
          <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
          Mengambil kontak...
        </Button>
      ) : null}
      {contactState === "error" ? (
        <ErrorAlert
          title="Gagal mengambil kontak"
          description="Kontak belum dapat diambil. Periksa koneksi lalu coba lagi."
          actionLabel="Coba lagi"
          onAction={handleFetch}
        />
      ) : null}
      {contactState === "available" ? (
        <Alert>
          <MessageCircle className="size-4" aria-hidden="true" />
          <AlertTitle>Kontak Pemasok tersedia</AlertTitle>
          <AlertDescription className="flex flex-col gap-2">
            <span>
              Kontak diambil dari endpoint setelah status Disetujui. Tautan
              memakai host tetap wa.me.
            </span>
            <div className="flex flex-wrap gap-2">
              <a
                href={DEMO_WHATSAPP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonVariants({ size: "sm" })}
              >
                Hubungi via WhatsApp
              </a>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setContactState("revoked")}
              >
                Simulasi persetujuan dicabut
              </Button>
            </div>
          </AlertDescription>
        </Alert>
      ) : null}
      {contactState === "revoked" ? (
        <ErrorAlert
          title="Persetujuan dicabut"
          description="Kontak tidak lagi tersedia setelah persetujuan dibatalkan oleh Pemasok."
        />
      ) : null}
    </div>
  );
};

type ExistingRequestStatusProps = {
  state: ExistingStatusOption;
  viewer: ViewerRole;
  onRetry: () => void;
};

const ExistingRequestStatus = ({
  state,
  viewer,
  onRetry,
}: ExistingRequestStatusProps) => {
  if (viewer !== "eligible") {
    return (
      <p className="text-muted-foreground text-xs">
        Query status permintaan pribadi dinonaktifkan untuk peran ini.
      </p>
    );
  }
  if (state === "none") {
    return null;
  }
  if (state === "loading") {
    return (
      <div
        aria-busy="true"
        aria-live="polite"
        className="flex flex-col gap-2 rounded-lg border p-3"
      >
        <span className="sr-only">Memuat status permintaan...</span>
        <Skeleton shape="line" width="45%" height={14} />
        <Skeleton shape="line" width="80%" height={12} />
        <Skeleton shape="line" width="35%" height={12} />
      </div>
    );
  }
  if (state === "error") {
    return (
      <ErrorAlert
        title="Gagal memuat status permintaan"
        description="Terjadi gangguan saat mengambil status permintaanmu. Data belum berubah."
        actionLabel="Coba lagi"
        onAction={onRetry}
      />
    );
  }
  if (state === "cooldown") {
    return (
      <Alert>
        <Clock className="size-4" aria-hidden="true" />
        <AlertTitle>Cooldown pengajuan aktif</AlertTitle>
        <AlertDescription>
          Kamu dapat mengajukan permintaan lagi setelah pukul 14.30 WIB
          (cooldownEndsAt dari server).
        </AlertDescription>
      </Alert>
    );
  }
  return (
    <div className="flex flex-col gap-3 rounded-lg border p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-medium">Status permintaan kamu</span>
        <RequestStatusBadge status={state} />
      </div>
      <p className="text-muted-foreground text-xs leading-relaxed">
        {REQUEST_STATUS_DESCRIPTION[state]}
      </p>
      {state === "Disetujui" ? <RequestContactAction /> : null}
    </div>
  );
};

type FreeErrorAction = "login" | "profile" | "reload_stock" | "retry";

type FreeErrorAlertConfig = {
  title: string;
  description: string;
  actionLabel?: string;
  action?: FreeErrorAction;
};

type FreeErrorAlertParams = {
  errorKey: FreeErrorKey | null;
  unit: string;
};

const buildFreeErrorAlert = ({
  errorKey,
  unit,
}: FreeErrorAlertParams): FreeErrorAlertConfig | null => {
  if (errorKey === null) {
    return null;
  }
  if (errorKey === "guest") {
    return {
      title: "Masuk terlebih dahulu",
      description:
        "Pengunjung diarahkan ke /login dengan callback internal yang aman saat menekan Minta barang.",
      actionLabel: "Ke /login",
      action: "login",
    };
  }
  if (errorKey === "incomplete") {
    return {
      title: "Profil belum lengkap",
      description:
        "Lengkapi profil di /profile terlebih dahulu. Permintaan tidak dikirim ulang otomatis setelah profil dilengkapi.",
      actionLabel: "Ke /profile",
      action: "profile",
    };
  }
  if (errorKey === "forbidden") {
    return {
      title: "Aksi tidak diizinkan",
      description:
        "Hanya Peminta dengan profil lengkap yang dapat mengajukan permintaan barang gratis.",
    };
  }
  if (errorKey === "quota_exceeded") {
    return {
      title: "Batas permintaan tercapai",
      description:
        "Kuota permintaan aktif kamu sudah habis. Selesaikan atau batalkan permintaan lain, lalu coba lagi.",
    };
  }
  if (errorKey === "cooldown") {
    return {
      title: "Cooldown pengajuan aktif",
      description:
        "Kamu dapat mengajukan permintaan lagi setelah pukul 14.30 WIB sesuai data backend.",
    };
  }
  if (errorKey === "stock_conflict") {
    return {
      title: "Stok tidak mencukupi",
      description: `Stok terbaru tinggal ${DEMO_LISTING.latestStock} ${unit}. Muat ulang data sebelum mengajukan permintaan.`,
      actionLabel: "Muat ulang data",
      action: "reload_stock",
    };
  }
  return {
    title: "Gangguan jaringan",
    description: "Permintaan belum terkirim. Periksa koneksi lalu coba lagi.",
    actionLabel: "Coba lagi",
    action: "retry",
  };
};

type FreeRequestPanelProps = {
  viewer: ViewerRole;
  scenario: FreeScenario;
  existingStatus: ExistingStatusOption;
  stock: number;
  unit: string;
  onRequestSubmitted: () => void;
  onExistingStatusRetry: () => void;
  onReloadStock: () => void;
};

const FreeRequestPanel = ({
  viewer,
  scenario,
  existingStatus,
  stock,
  unit,
  onRequestSubmitted,
  onExistingStatusRetry,
  onReloadStock,
}: FreeRequestPanelProps) => {
  const [quantityInput, setQuantityInput] = React.useState("1");
  const [note, setNote] = React.useState("");
  const [quantityError, setQuantityError] = React.useState<string | null>(null);
  const [noteError, setNoteError] = React.useState<string | null>(null);
  const [errorKey, setErrorKey] = React.useState<FreeErrorKey | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const scheduleMutation = useMutationTimer();

  const isActiveStatus =
    existingStatus === "Menunggu" || existingStatus === "Disetujui";
  const isBlockedStatus =
    existingStatus === "loading" ||
    existingStatus === "error" ||
    existingStatus === "cooldown" ||
    isActiveStatus;
  const showForm = viewer !== "eligible" || !isBlockedStatus;

  const finishMutation = (finalize: () => void) => {
    scheduleMutation(() => {
      setSubmitting(false);
      finalize();
    });
  };

  const handleQuantityChange = (value: string) => {
    setQuantityInput(value);
    setQuantityError(null);
    setErrorKey(null);
  };

  const handleNoteChange = (value: string) => {
    setNote(value);
    setNoteError(null);
    setErrorKey(null);
  };

  const handleSubmit = () => {
    if (submitting) {
      return;
    }
    setErrorKey(null);

    const validation = validateQuantity(quantityInput, stock, unit);
    const nextNoteError = validateNote(note);
    setQuantityError(validation.error);
    setNoteError(nextNoteError);
    if (validation.error || validation.value === null || nextNoteError) {
      return;
    }

    if (viewer === "guest") {
      setErrorKey("guest");
      return;
    }
    if (viewer === "incomplete") {
      setErrorKey("incomplete");
      return;
    }
    if (viewer === "supplier" || viewer === "admin") {
      setErrorKey("forbidden");
      return;
    }

    setSubmitting(true);
    finishMutation(() => {
      const stockResolved =
        scenario === "stock_conflict" && stock === DEMO_LISTING.latestStock;
      const effectiveScenario: FreeScenario = stockResolved
        ? "normal"
        : scenario;

      if (effectiveScenario === "normal") {
        setQuantityInput("1");
        setNote("");
        setQuantityError(null);
        setNoteError(null);
        setErrorKey(null);
        toast.add({
          title: "Permintaan berhasil dikirim",
          description:
            "Status permintaan Menunggu keputusan Pemasok. Stok belum berkurang.",
          type: "success",
        });
        onRequestSubmitted();
        return;
      }
      if (effectiveScenario === "quota_exceeded") {
        setErrorKey("quota_exceeded");
        return;
      }
      if (effectiveScenario === "cooldown") {
        setErrorKey("cooldown");
        return;
      }
      if (effectiveScenario === "stock_conflict") {
        setErrorKey("stock_conflict");
        return;
      }
      setErrorKey("network");
    });
  };

  const handleFormSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    handleSubmit();
  };

  const handleReloadStock = () => {
    onReloadStock();
    const parsed = Number.parseInt(quantityInput, 10);
    if (!Number.isNaN(parsed) && parsed > DEMO_LISTING.latestStock) {
      setQuantityInput(String(DEMO_LISTING.latestStock));
    }
    setQuantityError(null);
    setErrorKey(null);
    toast.add({
      title: "Stok diperbarui",
      description: `Stok terbaru ${DEMO_LISTING.latestStock} ${unit}. Jumlah sudah disesuaikan bila melebihi stok.`,
      type: "info",
    });
  };

  const errorAlert = buildFreeErrorAlert({
    errorKey,
    unit,
  });
  let errorAction: (() => void) | undefined;
  if (errorAlert?.action === "login") {
    errorAction = () => showRedirectToast("/login");
  } else if (errorAlert?.action === "profile") {
    errorAction = () => showRedirectToast("/profile");
  } else if (errorAlert?.action === "reload_stock") {
    errorAction = handleReloadStock;
  } else if (errorAlert?.action === "retry") {
    errorAction = handleSubmit;
  }

  return (
    <div className="flex flex-col gap-4 rounded-xl border p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold">Minta Barang Gratis</h3>
          <p className="text-muted-foreground text-xs">
            Pengajuan permintaan barang tanpa pembayaran.
          </p>
        </div>
        <Badge variant="secondary">Gratis</Badge>
      </div>
      <ExistingRequestStatus
        state={existingStatus}
        viewer={viewer}
        onRetry={onExistingStatusRetry}
      />
      {showForm ? (
        <form
          className="flex flex-col gap-4"
          onSubmit={handleFormSubmit}
          noValidate
        >
          <Alert>
            <Info className="size-4" aria-hidden="true" />
            <AlertTitle>Pemasok berhak menyetujui atau menolak</AlertTitle>
            <AlertDescription>
              Pengajuan berstatus Menunggu dan belum mengurangi stok. Stok
              berkurang setelah Pemasok menyetujui permintaan.
            </AlertDescription>
          </Alert>
          <QuantitySelector
            id="free-quantity"
            value={quantityInput}
            unit={unit}
            stock={stock}
            disabled={submitting}
            error={quantityError}
            onChange={handleQuantityChange}
          />
          <RequestNoteField
            id="free-note"
            value={note}
            error={noteError}
            disabled={submitting}
            onChange={handleNoteChange}
          />
          {errorAlert ? (
            <ErrorAlert
              title={errorAlert.title}
              description={errorAlert.description}
              actionLabel={errorAlert.actionLabel}
              onAction={errorAction}
            />
          ) : null}
          <Button type="submit" className="w-full" disabled={submitting}>
            {submitting ? (
              <>
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                Mengirim...
              </>
            ) : (
              "Minta barang"
            )}
          </Button>
          <p className="text-muted-foreground text-xs">
            Tidak ada pembayaran. Permintaan berstatus Menunggu sampai Pemasok
            memutuskan.
          </p>
        </form>
      ) : (
        <p className="text-muted-foreground text-xs">
          Form permintaan disembunyikan selama permintaan aktif, cooldown, atau
          status gagal dimuat. Ubah kontrol simulasi untuk mencoba state lain.
        </p>
      )}
    </div>
  );
};

const LISTING_TYPE_OPTIONS: ReadonlyArray<SegmentedOption<ListingType>> = [
  { value: "paid", label: "Berbayar" },
  { value: "free", label: "Gratis" },
];

const VIEWER_OPTIONS: ReadonlyArray<SegmentedOption<ViewerRole>> = [
  { value: "guest", label: "Tamu" },
  { value: "incomplete", label: "Profil belum lengkap" },
  { value: "eligible", label: "Peminta eligible" },
  { value: "supplier", label: "Pemasok" },
  { value: "admin", label: "Admin" },
];

const SUPPLIER_OPTIONS: ReadonlyArray<SegmentedOption<SupplierVerification>> = [
  { value: "verified", label: "Terverifikasi" },
  { value: "unverified", label: "Belum terverifikasi" },
];

const PAID_SCENARIO_OPTIONS: ReadonlyArray<SegmentedOption<PaidScenario>> = [
  { value: "normal", label: "Normal" },
  { value: "price_changed", label: "Harga berubah" },
  { value: "stock_insufficient", label: "Stok kurang" },
  { value: "quota_exceeded", label: "Kuota habis" },
  { value: "forbidden", label: "Akses ditolak" },
  { value: "network", label: "Jaringan/5xx" },
];

const EXISTING_STATUS_OPTIONS: ReadonlyArray<
  SegmentedOption<ExistingStatusOption>
> = [
  { value: "none", label: "Tidak ada" },
  { value: "loading", label: "Loading" },
  { value: "error", label: "Error" },
  { value: "cooldown", label: "Cooldown" },
  { value: "Menunggu", label: "Menunggu" },
  { value: "Disetujui", label: "Disetujui" },
  { value: "Ditolak", label: "Ditolak" },
  { value: "Dibatalkan", label: "Dibatalkan" },
  { value: "Kedaluwarsa", label: "Kedaluwarsa" },
  { value: "Dibatalkan Pemasok", label: "Dibatalkan Pemasok" },
];

const FREE_SCENARIO_OPTIONS: ReadonlyArray<SegmentedOption<FreeScenario>> = [
  { value: "normal", label: "Normal" },
  { value: "quota_exceeded", label: "Kuota habis" },
  { value: "cooldown", label: "Cooldown" },
  { value: "stock_conflict", label: "Stok bentrok" },
  { value: "network", label: "Jaringan/5xx" },
];

export const ListingDetailDemo = () => {
  const [listingType, setListingType] = React.useState<ListingType>("paid");
  const [viewer, setViewer] = React.useState<ViewerRole>("eligible");
  const [supplierVerification, setSupplierVerification] =
    React.useState<SupplierVerification>("verified");
  const [paidScenario, setPaidScenario] =
    React.useState<PaidScenario>("normal");
  const [freeScenario, setFreeScenario] =
    React.useState<FreeScenario>("normal");
  const [existingStatus, setExistingStatus] =
    React.useState<ExistingStatusOption>("none");
  const [confirmedPrice, setConfirmedPrice] = React.useState<number | null>(
    null,
  );
  const [latestStock, setLatestStock] = React.useState<number | null>(null);

  const effectiveUnitPrice = confirmedPrice ?? DEMO_LISTING.unitPrice;
  const effectiveStock = latestStock ?? DEMO_LISTING.stock;
  const isSupplierVerified = supplierVerification === "verified";

  const handleListingTypeChange = (value: ListingType) => {
    setListingType(value);
    setConfirmedPrice(null);
    setLatestStock(null);
  };

  const handlePaidScenarioChange = (value: PaidScenario) => {
    setPaidScenario(value);
    setConfirmedPrice(null);
    setLatestStock(null);
  };

  const handleFreeScenarioChange = (value: FreeScenario) => {
    setFreeScenario(value);
    setLatestStock(null);
  };

  const handleConfirmPrice = () => {
    setConfirmedPrice(DEMO_LISTING.latestPrice);
  };

  const handleReloadStock = () => {
    setLatestStock(DEMO_LISTING.latestStock);
  };

  const handleExistingStatusRetry = () => {
    setExistingStatus("none");
    toast.add({
      title: "Status dimuat ulang",
      description: "Tidak ada permintaan aktif untuk listing ini.",
      type: "info",
    });
  };

  const handleRequestSubmitted = () => {
    setExistingStatus("Menunggu");
  };

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Kontrol Simulasi</CardTitle>
          <CardDescription>
            Ubah jenis listing, peran pengunjung, dan skenario respons server
            untuk melihat state komponen.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="grid gap-4 md:grid-cols-2">
            <SegmentedControl
              label="Jenis listing"
              value={listingType}
              options={LISTING_TYPE_OPTIONS}
              onChange={handleListingTypeChange}
            />
            <SegmentedControl
              label="Peran pengunjung"
              value={viewer}
              options={VIEWER_OPTIONS}
              onChange={setViewer}
            />
            <SegmentedControl
              label="Verifikasi Pemasok"
              value={supplierVerification}
              options={SUPPLIER_OPTIONS}
              onChange={setSupplierVerification}
            />
            {listingType === "paid" ? (
              <SegmentedControl
                label="Skenario server (pesanan berbayar)"
                value={paidScenario}
                options={PAID_SCENARIO_OPTIONS}
                onChange={handlePaidScenarioChange}
              />
            ) : (
              <SegmentedControl
                label="Status permintaan saya (ExistingRequestStatus)"
                value={existingStatus}
                options={EXISTING_STATUS_OPTIONS}
                onChange={setExistingStatus}
              />
            )}
          </div>
          {listingType === "free" ? (
            <SegmentedControl
              label="Skenario server (permintaan gratis)"
              value={freeScenario}
              options={FREE_SCENARIO_OPTIONS}
              onChange={handleFreeScenarioChange}
            />
          ) : null}
        </CardContent>
      </Card>
      <div className="rounded-xl border p-4 md:p-6">
        <div className="grid gap-6 lg:grid-cols-2">
          <ListingGallery images={DEMO_PHOTOS} name={DEMO_LISTING.name} />
          <div className="flex flex-col gap-4">
            <ListingSummary
              listingType={listingType}
              name={DEMO_LISTING.name}
              category={DEMO_LISTING.category}
              unit={DEMO_LISTING.unit}
              unitPrice={listingType === "paid" ? effectiveUnitPrice : null}
            />
            <ListingMetadata
              description={DEMO_LISTING.description}
              stock={effectiveStock}
              unit={DEMO_LISTING.unit}
              district={DEMO_LISTING.district}
              city={DEMO_LISTING.city}
            />
            <SupplierSummary
              name={DEMO_LISTING.supplierName}
              supplierType={DEMO_LISTING.supplierType}
              district={DEMO_LISTING.district}
              city={DEMO_LISTING.city}
              isVerified={isSupplierVerified}
            />
            {listingType === "paid" ? (
              <PaidOrderPanel
                key={paidScenario}
                viewer={viewer}
                scenario={paidScenario}
                unitPrice={effectiveUnitPrice}
                stock={effectiveStock}
                unit={DEMO_LISTING.unit}
                onConfirmPrice={handleConfirmPrice}
                onReloadStock={handleReloadStock}
              />
            ) : (
              <FreeRequestPanel
                key={freeScenario}
                viewer={viewer}
                scenario={freeScenario}
                existingStatus={existingStatus}
                stock={effectiveStock}
                unit={DEMO_LISTING.unit}
                onRequestSubmitted={handleRequestSubmitted}
                onExistingStatusRetry={handleExistingStatusRetry}
                onReloadStock={handleReloadStock}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
