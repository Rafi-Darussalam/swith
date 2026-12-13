"use client";

import Link from "next/link";
import { useState } from "react";
import type { FormEvent } from "react";
import { ArrowLeft, ImagePlus } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { RegionSelectFields } from "@/features/profile/components/region-select-fields";
import type { DemoListing } from "@/features/listing/mock/demo-listings";
import {
  CATEGORY_LABELS,
  formatRupiah,
} from "@/features/listing/mock/demo-listings";

interface SupplierListingFormProps {
  initialItem?: DemoListing;
  mode: "create" | "edit";
}

export function SupplierListingForm({
  initialItem,
  mode,
}: SupplierListingFormProps) {
  const [title, setTitle] = useState(initialItem?.title ?? "");
  const [category, setCategory] = useState(initialItem?.category ?? "bahan_sisa_produksi");
  const [listingType, setListingType] = useState(initialItem?.listingType ?? "paid");
  const [description, setDescription] = useState(initialItem?.description ?? "");
  const [stock, setStock] = useState(
    initialItem ? String(initialItem.stockQuantity) : ""
  );
  const [unit, setUnit] = useState(initialItem?.unit ?? "kg");
  const [price, setPrice] = useState(
    initialItem?.pricePerUnit === null || initialItem?.pricePerUnit === undefined
      ? ""
      : String(initialItem.pricePerUnit)
  );
  const [regencyId, setRegencyId] = useState("");
  const [districtId, setDistrictId] = useState("");
  const [photoFiles, setPhotoFiles] = useState<File[]>([]);
  const [submitted, setSubmitted] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  const submitLabel = mode === "create" ? "Periksa pratinjau" : "Periksa perubahan";

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextErrors: string[] = [];
    if (title.trim().length < 5 || title.trim().length > 120) {
      nextErrors.push("Judul barang harus terdiri dari 5–120 karakter.");
    }
    if (description.trim().length < 20) {
      nextErrors.push("Deskripsi minimal 20 karakter.");
    }
    if (!regencyId || !districtId) {
      nextErrors.push("Pilih kota/kabupaten dan kecamatan barang.");
    }
    const stockNumber = Number(stock);
    if (!Number.isInteger(stockNumber) || stockNumber < 1) {
      nextErrors.push("Stok harus berupa bilangan bulat lebih dari 0.");
    }
    if (listingType === "paid") {
      const priceNumber = Number(price);
      if (!Number.isSafeInteger(priceNumber) || priceNumber < 1) {
        nextErrors.push("Harga per unit wajib berupa bilangan bulat positif.");
      }
    }
    if (photoFiles.length < 1 && !initialItem?.photos.length) {
      nextErrors.push("Tambahkan minimal satu foto untuk pratinjau.");
    }
    if (photoFiles.length > 5) {
      nextErrors.push("Maksimal lima foto.");
    }
    if (photoFiles.some((file) => !["image/jpeg", "image/png"].includes(file.type))) {
      nextErrors.push("Foto hanya boleh menggunakan JPG atau PNG.");
    }
    if (photoFiles.some((file) => file.size > 5 * 1024 * 1024)) {
      nextErrors.push("Ukuran setiap foto maksimal 5 MB.");
    }
    setErrors(nextErrors);
    setSubmitted(nextErrors.length === 0);
  };

  return (
    <main className="mx-auto w-full max-w-4xl px-4 pb-28 pt-8 sm:px-6 lg:px-8 lg:pb-16">
      <Button
        render={<Link href="/supplier/listings" />}
        variant="ghost"
        className="-ml-3 mb-5"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Kembali ke postingan
      </Button>

      <header className="mb-7 border-b pb-6">
        <Badge variant="outline" className="font-normal">
          Mode demo
        </Badge>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">
          {mode === "create" ? "Posting barang" : "Edit postingan"}
        </h1>
        <p className="text-muted-foreground mt-2 max-w-2xl text-sm leading-6">
          {mode === "create"
            ? "Isi informasi barang agar calon peminta dapat memahami kondisi dan penawarannya."
            : "Perbarui informasi postingan. Perubahan pada halaman ini belum disimpan ke server."}
        </p>
      </header>

      <Alert className="mb-6">
        <AlertTitle>Formulir belum terhubung ke backend E2</AlertTitle>
        <AlertDescription>
          Validasi dasar dan pratinjau ini berjalan di browser. Data tidak
          dikirim atau disimpan ke database.
        </AlertDescription>
      </Alert>

      {submitted ? (
        <Alert className="mb-6">
          <AlertTitle>Pratinjau siap</AlertTitle>
          <AlertDescription>
            Formulir lolos validasi antarmuka. Belum ada postingan yang dibuat
            atau diperbarui di server.
          </AlertDescription>
        </Alert>
      ) : null}

      {errors.length > 0 ? (
        <Alert variant="destructive" className="mb-6">
          <AlertTitle>Periksa kembali data barang</AlertTitle>
          <AlertDescription>
            <ul className="list-disc space-y-1 pl-4">
              {errors.map((error) => (
                <li key={error}>{error}</li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      ) : null}

      <form className="space-y-7" onSubmit={handleSubmit}>
        <section className="space-y-5">
          <div>
            <h2 className="font-semibold">Informasi barang</h2>
            <p className="text-muted-foreground mt-1 text-sm">
              Informasi utama yang tampil di katalog publik.
            </p>
          </div>

          <Field>
            <FieldLabel htmlFor="listing-title">Nama barang</FieldLabel>
            <Input
              id="listing-title"
              maxLength={120}
              placeholder="Contoh: Potongan kain katun sisa produksi"
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
                setSubmitted(false);
              }}
            />
            <FieldDescription>5–120 karakter.</FieldDescription>
          </Field>

          <div className="grid gap-5 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="listing-category">Kategori</FieldLabel>
              <Select
                value={category}
                onValueChange={(value) => setCategory(value as typeof category)}
              >
                <SelectTrigger id="listing-category" className="w-full">
                  <SelectValue placeholder="Pilih kategori" />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <Field>
              <FieldLabel htmlFor="listing-type">Jenis penawaran</FieldLabel>
              <Select
                value={listingType}
                onValueChange={(value) => {
                  const next = value as "paid" | "free";
                  setListingType(next);
                  if (next === "free") setPrice("");
                  setSubmitted(false);
                }}
              >
                <SelectTrigger id="listing-type" className="w-full">
                  <SelectValue placeholder="Pilih jenis penawaran" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="paid">Berbayar</SelectItem>
                  <SelectItem value="free">Gratis</SelectItem>
                </SelectContent>
              </Select>
            </Field>
          </div>

          <Field>
            <FieldLabel htmlFor="listing-description">Deskripsi</FieldLabel>
            <Textarea
              id="listing-description"
              maxLength={2000}
              rows={5}
              placeholder="Jelaskan kondisi, ukuran, variasi, atau informasi penting lainnya."
              value={description}
              onChange={(event) => {
                setDescription(event.target.value);
                setSubmitted(false);
              }}
            />
            <FieldDescription>
              Minimal 20 karakter. Hindari klaim kondisi yang tidak dapat
              dipastikan.
            </FieldDescription>
          </Field>
        </section>

        <section className="space-y-4 border-t pt-6">
          <div>
            <h2 className="font-semibold">Lokasi barang</h2>
            <p className="text-muted-foreground mt-1 text-sm">
              Gunakan daftar wilayah yang sama dengan profil usaha.
            </p>
          </div>
          <RegionSelectFields
            regencyId={regencyId}
            districtId={districtId}
            onRegencyChange={(value) => {
              setRegencyId(value);
              setDistrictId("");
              setSubmitted(false);
            }}
            onDistrictChange={(value) => {
              setDistrictId(value);
              setSubmitted(false);
            }}
          />
        </section>

        <section className="space-y-5 border-t pt-6">
          <div>
            <h2 className="font-semibold">Stok dan harga</h2>
            <p className="text-muted-foreground mt-1 text-sm">
              Harga menggunakan satuan yang sama dengan stok.
            </p>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="listing-stock">Jumlah stok</FieldLabel>
              <Input
                id="listing-stock"
                type="number"
                min={1}
                step={1}
                inputMode="numeric"
                value={stock}
                onChange={(event) => {
                  setStock(event.target.value);
                  setSubmitted(false);
                }}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="listing-unit">Satuan</FieldLabel>
              <Select
                value={unit}
                onValueChange={(value) => {
                  setUnit(value);
                  setSubmitted(false);
                }}
              >
                <SelectTrigger id="listing-unit" className="w-full">
                  <SelectValue placeholder="Pilih satuan" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="kg">Kilogram (kg)</SelectItem>
                  <SelectItem value="gram">Gram</SelectItem>
                  <SelectItem value="pcs">Pcs</SelectItem>
                  <SelectItem value="lembar">Lembar</SelectItem>
                  <SelectItem value="unit">Unit</SelectItem>
                  <SelectItem value="ikat">Ikat</SelectItem>
                  <SelectItem value="liter">Liter</SelectItem>
                </SelectContent>
              </Select>
            </Field>
          </div>

          <Field>
            <FieldLabel htmlFor="listing-price">Harga per {unit}</FieldLabel>
            <Input
              id="listing-price"
              type="number"
              min={1}
              step={1}
              inputMode="numeric"
              disabled={listingType === "free"}
              placeholder={
                listingType === "free"
                  ? "Tidak berlaku untuk barang gratis"
                  : "Contoh: 18000"
              }
              value={price}
              onChange={(event) => {
                setPrice(event.target.value);
                setSubmitted(false);
              }}
            />
            <FieldDescription>
              {listingType === "free"
                ? "Harga tidak diperlukan untuk penawaran gratis."
                : \`Pratinjau harga: \${formatRupiah(Number(price) || null)} per \${unit}.\`}
            </FieldDescription>
          </Field>
        </section>

        <section className="space-y-4 border-t pt-6">
          <div>
            <h2 className="font-semibold">Foto barang</h2>
            <p className="text-muted-foreground mt-1 text-sm">
              Satu sampai lima foto JPG atau PNG, maksimal 5 MB per foto.
            </p>
          </div>
          <Field>
            <FieldLabel htmlFor="listing-photos">Pilih foto</FieldLabel>
            <Input
              id="listing-photos"
              type="file"
              accept="image/jpeg,image/png"
              multiple
              onChange={(event) => {
                setPhotoFiles(Array.from(event.target.files ?? []));
                setSubmitted(false);
              }}
            />
            <FieldDescription>
              File hanya dibaca untuk pratinjau formulir. Validasi file final
              tetap harus dilakukan oleh server.
            </FieldDescription>
          </Field>
          {photoFiles.length > 0 ? (
            <ul className="divide-y border-y text-sm">
              {photoFiles.map((file) => (
                <li
                  key={\`\${file.name}-\${file.lastModified}\`}
                  className="flex items-center gap-2 py-2"
                >
                  <ImagePlus className="text-muted-foreground size-4" />
                  <span className="truncate">{file.name}</span>
                  <span className="text-muted-foreground ml-auto text-xs">
                    {(file.size / 1024 / 1024).toFixed(2)} MB
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
        </section>

        <div className="flex flex-col-reverse gap-2 border-t pt-5 sm:flex-row sm:justify-end">
          <Button
            render={<Link href="/supplier/listings" />}
            type="button"
            variant="outline"
          >
            Batal
          </Button>
          <Button type="submit">{submitLabel}</Button>
        </div>
      </form>
    </main>
  );
}
