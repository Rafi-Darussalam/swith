"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, CheckCircle2, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import type { Control, FieldErrors, UseFormRegister } from "react-hook-form";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { RegionSelectFields } from "@/features/profile/components/region-select-fields";
import { createListingAction } from "@/modules/listing/actions";
import {
  LISTING_CATEGORIES,
  createListingSchema,
} from "@/shared/schemas/listing";
import type {
  CreateListingInput,
  ListingCategory,
  ListingType,
} from "@/shared/schemas/listing";

import { ListingPhotoUploadField } from "./listing-photo-upload-field";
import type { UploadedListingPhoto } from "./listing-photo-upload-field";

const CATEGORY_LABELS: Record<ListingCategory, string> = {
  bahan_sisa_produksi: "Bahan Sisa Produksi",
  barang_berlebih: "Barang Berlebih",
  barang_bekas_layak_pakai: "Barang Bekas Layak Pakai",
};

const FORM_FIELDS: readonly (keyof CreateListingInput)[] = [
  "category",
  "listingType",
  "title",
  "description",
  "stockQuantity",
  "unit",
  "pricePerUnit",
  "regencyId",
  "districtId",
  "photos",
];

const parseIntegerInput = (rawValue: unknown): number | null => {
  if (typeof rawValue === "number") {
    return Number.isFinite(rawValue) ? rawValue : null;
  }

  if (typeof rawValue !== "string") {
    return null;
  }

  const trimmed = rawValue.trim();

  return trimmed.length === 0 ? null : Number(trimmed);
};

interface CreateListingAlertsProps {
  isVerifiedSupplier: boolean;
  serverError: string | null;
  createdTitle: string | null;
}

const CreateListingAlerts = ({
  isVerifiedSupplier,
  serverError,
  createdTitle,
}: CreateListingAlertsProps) => (
  <>
    {!isVerifiedSupplier && (
      <Alert variant="destructive">
        <ShieldAlert className="size-4" />
        <AlertTitle>Akun Pemasok Belum Terverifikasi</AlertTitle>
        <AlertDescription className="space-y-2">
          <p>
            Hanya Pemasok terverifikasi yang dapat memposting barang. Lengkapi
            profil usaha dan tunggu persetujuan Admin terlebih dahulu.
          </p>
          <Link
            href="/profile"
            className="inline-block font-medium underline underline-offset-4"
          >
            Lihat status verifikasi profil
          </Link>
        </AlertDescription>
      </Alert>
    )}

    {serverError !== null && (
      <Alert variant="destructive">
        <AlertCircle className="size-4" />
        <AlertTitle>Posting Gagal</AlertTitle>
        <AlertDescription>{serverError}</AlertDescription>
      </Alert>
    )}

    {createdTitle !== null && (
      <Alert>
        <CheckCircle2 className="text-primary size-4" />
        <AlertTitle>Barang Berhasil Diposting</AlertTitle>
        <AlertDescription>
          {createdTitle} telah dipublikasikan dengan status aktif.
        </AlertDescription>
      </Alert>
    )}
  </>
);

interface CreateListingDetailsSectionProps {
  register: UseFormRegister<CreateListingInput>;
  control: Control<CreateListingInput>;
  errors: FieldErrors<CreateListingInput>;
  isDisabled: boolean;
}

const CreateListingDetailsSection = ({
  register,
  control,
  errors,
  isDisabled,
}: CreateListingDetailsSectionProps) => (
  <section className="border-border bg-card space-y-4 rounded-xl border p-4 sm:p-5">
    <h2 className="text-sm font-semibold">Informasi Barang</h2>

    <div className="grid gap-4 md:grid-cols-2">
      <Field data-invalid={Boolean(errors.title)}>
        <FieldLabel htmlFor="listing-title">Nama Barang</FieldLabel>
        <Input
          id="listing-title"
          placeholder="Contoh: Kain Perca Katun Combed 30s"
          disabled={isDisabled}
          aria-invalid={Boolean(errors.title)}
          {...register("title")}
        />
        <FieldError errors={[errors.title]} />
      </Field>

      <Field data-invalid={Boolean(errors.category)}>
        <FieldLabel htmlFor="listing-category">Jenis Barang</FieldLabel>
        <Controller
          name="category"
          control={control}
          render={({ field }) => (
            <Select
              value={field.value ?? ""}
              onValueChange={(value) => {
                if (value !== null) {
                  field.onChange(value);
                }
              }}
              disabled={isDisabled}
            >
              <SelectTrigger
                id="listing-category"
                aria-invalid={Boolean(errors.category)}
              >
                <SelectValue placeholder="Pilih jenis barang" />
              </SelectTrigger>
              <SelectContent>
                {LISTING_CATEGORIES.map((category) => (
                  <SelectItem key={category} value={category}>
                    {CATEGORY_LABELS[category]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
        <FieldError errors={[errors.category]} />
      </Field>
    </div>

    <Field data-invalid={Boolean(errors.description)}>
      <FieldLabel htmlFor="listing-description">Deskripsi</FieldLabel>
      <Textarea
        id="listing-description"
        rows={4}
        placeholder="Jelaskan kondisi barang, ukuran/bahan, serta ketentuan pengambilan."
        disabled={isDisabled}
        aria-invalid={Boolean(errors.description)}
        {...register("description")}
      />
      <FieldError errors={[errors.description]} />
    </Field>
  </section>
);

interface CreateListingOfferSectionProps {
  register: UseFormRegister<CreateListingInput>;
  control: Control<CreateListingInput>;
  errors: FieldErrors<CreateListingInput>;
  listingType: ListingType;
  isDisabled: boolean;
  onListingTypeChange: (nextType: ListingType) => void;
}

const CreateListingOfferSection = ({
  register,
  control,
  errors,
  listingType,
  isDisabled,
  onListingTypeChange,
}: CreateListingOfferSectionProps) => (
  <section className="border-border bg-card space-y-4 rounded-xl border p-4 sm:p-5">
    <h2 className="text-sm font-semibold">Penawaran, Stok, & Harga</h2>

    <Field data-invalid={Boolean(errors.listingType)}>
      <FieldLabel>Tipe Penawaran</FieldLabel>
      <Controller
        name="listingType"
        control={control}
        render={({ field }) => (
          <RadioGroup
            value={field.value}
            onValueChange={(value) => {
              onListingTypeChange(value === "free" ? "free" : "paid");
            }}
            disabled={isDisabled}
            className="grid gap-3 sm:grid-cols-2"
          >
            <label
              htmlFor="listing-type-paid"
              className="border-border flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2.5 text-sm"
            >
              <RadioGroupItem id="listing-type-paid" value="paid" />
              <span>Jual (Berbayar)</span>
            </label>
            <label
              htmlFor="listing-type-free"
              className="border-border flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2.5 text-sm"
            >
              <RadioGroupItem id="listing-type-free" value="free" />
              <span>Gratis</span>
            </label>
          </RadioGroup>
        )}
      />
      <FieldError errors={[errors.listingType]} />
    </Field>

    <div className="grid gap-4 sm:grid-cols-3">
      <Field data-invalid={Boolean(errors.stockQuantity)}>
        <FieldLabel htmlFor="listing-stock">Jumlah Stok</FieldLabel>
        <Input
          id="listing-stock"
          type="number"
          min={1}
          step={1}
          disabled={isDisabled}
          aria-invalid={Boolean(errors.stockQuantity)}
          {...register("stockQuantity", {
            setValueAs: parseIntegerInput,
          })}
        />
        <FieldError errors={[errors.stockQuantity]} />
      </Field>

      <Field data-invalid={Boolean(errors.unit)}>
        <FieldLabel htmlFor="listing-unit">Satuan</FieldLabel>
        <Input
          id="listing-unit"
          placeholder="kg, pcs, meter, karung"
          disabled={isDisabled}
          aria-invalid={Boolean(errors.unit)}
          {...register("unit")}
        />
        <FieldError errors={[errors.unit]} />
      </Field>

      {listingType === "paid" && (
        <Field data-invalid={Boolean(errors.pricePerUnit)}>
          <FieldLabel htmlFor="listing-price">Harga per Satuan (Rp)</FieldLabel>
          <Input
            id="listing-price"
            type="number"
            min={1}
            step={1}
            placeholder="Contoh: 15000"
            disabled={isDisabled}
            aria-invalid={Boolean(errors.pricePerUnit)}
            {...register("pricePerUnit", {
              setValueAs: parseIntegerInput,
            })}
          />
          <FieldError errors={[errors.pricePerUnit]} />
        </Field>
      )}
    </div>
  </section>
);

interface CreateListingFormProps {
  isVerifiedSupplier: boolean;
}

export const CreateListingForm = ({
  isVerifiedSupplier,
}: CreateListingFormProps) => {
  const [photos, setPhotos] = useState<UploadedListingPhoto[]>([]);
  const [serverError, setServerError] = useState<string | null>(null);
  const [createdTitle, setCreatedTitle] = useState<string | null>(null);

  const {
    register,
    control,
    handleSubmit,
    setValue,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CreateListingInput>({
    resolver: zodResolver(createListingSchema),
    defaultValues: {
      category: undefined,
      listingType: "paid",
      title: "",
      description: "",
      stockQuantity: 1,
      unit: "",
      pricePerUnit: undefined,
      regencyId: "",
      districtId: "",
      photos: [],
    },
  });

  const listingType = useWatch({ control, name: "listingType" });
  const isDisabled = !isVerifiedSupplier || isSubmitting;

  const handlePhotosChange = (nextPhotos: UploadedListingPhoto[]) => {
    setPhotos(nextPhotos);
    setValue(
      "photos",
      nextPhotos.map(({ storageKey, mimeType, sizeBytes }) => ({
        storageKey,
        mimeType,
        sizeBytes,
      })),
      { shouldValidate: true },
    );
  };

  const handleListingTypeChange = (nextType: ListingType) => {
    setValue("listingType", nextType, { shouldValidate: true });

    if (nextType === "free") {
      setValue("pricePerUnit", null, { shouldValidate: true });
    }
  };

  const onSubmit = async (data: CreateListingInput) => {
    setServerError(null);
    setCreatedTitle(null);

    const payload: CreateListingInput = {
      ...data,
      pricePerUnit: data.listingType === "free" ? null : data.pricePerUnit,
    };

    const result = await createListingAction(payload);

    if (!result.ok) {
      if (result.error.fieldErrors !== undefined) {
        for (const field of FORM_FIELDS) {
          const message = result.error.fieldErrors[field]?.at(0);

          if (message !== undefined) {
            setError(field, { message });
          }
        }
      }

      setServerError(result.error.message);
      toast.add({
        title: "Gagal memposting barang",
        description: result.error.message,
        type: "error",
      });

      return;
    }

    setCreatedTitle(result.data.title);
    setPhotos([]);
    reset();
    toast.add({
      title: "Barang berhasil diposting",
      description: `"${result.data.title}" kini tampil di daftar barang publik.`,
      type: "success",
    });
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-lg font-semibold tracking-tight">Posting Barang</h1>
        <p className="text-muted-foreground text-sm">
          Lengkapi detail barang yang ingin Anda jual atau bagikan secara
          gratis.
        </p>
      </div>

      <CreateListingAlerts
        isVerifiedSupplier={isVerifiedSupplier}
        serverError={serverError}
        createdTitle={createdTitle}
      />

      <form
        onSubmit={(event) => {
          void handleSubmit(onSubmit)(event);
        }}
        className="grid gap-6 lg:grid-cols-12 lg:items-start"
      >
        <div className="space-y-6 lg:col-span-8">
          <CreateListingDetailsSection
            register={register}
            control={control}
            errors={errors}
            isDisabled={isDisabled}
          />

          <CreateListingOfferSection
            register={register}
            control={control}
            errors={errors}
            listingType={listingType}
            isDisabled={isDisabled}
            onListingTypeChange={handleListingTypeChange}
          />

          <section className="border-border bg-card space-y-4 rounded-xl border p-4 sm:p-5">
            <h2 className="text-sm font-semibold">Lokasi Barang</h2>
            <Controller
              name="regencyId"
              control={control}
              render={({ field: regencyField }) => (
                <Controller
                  name="districtId"
                  control={control}
                  render={({ field: districtField }) => (
                    <RegionSelectFields
                      regencyId={regencyField.value}
                      districtId={districtField.value}
                      onRegencyChange={(value) => {
                        regencyField.onChange(value);
                      }}
                      onDistrictChange={(value) => {
                        districtField.onChange(value);
                      }}
                      disabled={isDisabled}
                      regencyError={errors.regencyId?.message}
                      districtError={errors.districtId?.message}
                    />
                  )}
                />
              )}
            />
          </section>
        </div>

        <div className="lg:sticky lg:top-20 lg:col-span-4">
          <section className="border-border bg-card rounded-xl border p-4 sm:p-5">
            <ListingPhotoUploadField
              value={photos}
              onChange={handlePhotosChange}
              disabled={isDisabled}
              error={errors.photos?.message}
            />
          </section>
        </div>

        <div className="flex justify-end lg:col-span-8">
          <Button type="submit" size="lg" disabled={isDisabled}>
            {isSubmitting ? "Memposting..." : "Posting Barang"}
          </Button>
        </div>
      </form>
    </div>
  );
};
