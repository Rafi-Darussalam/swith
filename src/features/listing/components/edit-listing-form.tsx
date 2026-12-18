"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, ArrowLeft, Info } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import type { Control, FieldErrors, UseFormRegister } from "react-hook-form";
import { z } from "zod";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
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
import { updateListingAction } from "@/modules/listing/actions";
import type { SupplierListingDetail } from "@/modules/listing/listing-service";
import {
  LISTING_CATEGORIES,
  updateListingSchema,
} from "@/shared/schemas/listing";
import type {
  ListingCategory,
  ListingType,
  UpdateListingInput,
} from "@/shared/schemas/listing";

import { ListingPhotoUploadField } from "./listing-photo-upload-field";
import type { UploadedListingPhoto } from "./listing-photo-upload-field";

const CATEGORY_LABELS: Record<ListingCategory, string> = {
  bahan_sisa_produksi: "Bahan Sisa Produksi",
  barang_berlebih: "Barang Berlebih",
  barang_bekas_layak_pakai: "Barang Bekas Layak Pakai",
};

const FORM_FIELDS: readonly (keyof UpdateListingInput)[] = [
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

const staleVersionDetailsSchema = z.object({
  currentStockQuantity: z.number().optional(),
  currentVersion: z.number().optional(),
});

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

const toUploadedPhotos = (listing: SupplierListingDetail) =>
  listing.photos.map(
    (photo, index) =>
      ({
        storageKey: photo.storageKey,
        mimeType: photo.mimeType,
        sizeBytes: photo.sizeBytes,
        name: `Foto ${index + 1}`,
      }) satisfies UploadedListingPhoto,
  );

interface EditListingAlertsProps {
  isClosed: boolean;
  isLocked: boolean;
  serverError: string | null;
}

const EditListingAlerts = ({
  isClosed,
  isLocked,
  serverError,
}: EditListingAlertsProps) => (
  <>
    {isClosed && (
      <Alert variant="destructive">
        <AlertCircle className="size-4" />
        <AlertTitle>Postingan Sudah Ditutup</AlertTitle>
        <AlertDescription>
          Postingan yang sudah ditutup tidak dapat diaktifkan kembali.
        </AlertDescription>
      </Alert>
    )}

    {isLocked && (
      <Alert>
        <Info className="size-4" />
        <AlertTitle>Sebagian Field Terkunci</AlertTitle>
        <AlertDescription>
          Tipe penawaran (jual/gratis) dan satuan tidak dapat diubah selama
          masih ada pesanan atau permintaan aktif pada barang ini.
        </AlertDescription>
      </Alert>
    )}

    {serverError !== null && (
      <Alert variant="destructive">
        <AlertCircle className="size-4" />
        <AlertTitle>Perubahan Gagal</AlertTitle>
        <AlertDescription>{serverError}</AlertDescription>
      </Alert>
    )}
  </>
);

interface EditListingDetailsSectionProps {
  register: UseFormRegister<UpdateListingInput>;
  control: Control<UpdateListingInput>;
  errors: FieldErrors<UpdateListingInput>;
  isDisabled: boolean;
  isLocked: boolean;
  onListingTypeChange: (nextType: ListingType) => void;
}

const EditListingDetailsSection = ({
  register,
  control,
  errors,
  isDisabled,
  isLocked,
  onListingTypeChange,
}: EditListingDetailsSectionProps) => (
  <section className="border-border bg-card space-y-4 rounded-xl border p-4 sm:p-5">
    <h2 className="text-sm font-semibold">Informasi Barang</h2>

    <Field data-invalid={Boolean(errors.title)}>
      <FieldLabel htmlFor="edit-listing-title">Nama Barang</FieldLabel>
      <Input
        id="edit-listing-title"
        disabled={isDisabled}
        aria-invalid={Boolean(errors.title)}
        {...register("title")}
      />
      <FieldError errors={[errors.title]} />
    </Field>

    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <Field data-invalid={Boolean(errors.category)}>
        <FieldLabel htmlFor="edit-listing-category">Jenis Barang</FieldLabel>
        <Controller
          name="category"
          control={control}
          render={({ field }) => (
            <Select
              value={field.value}
              onValueChange={(value) => {
                field.onChange(value ?? "");
              }}
              disabled={isDisabled}
            >
              <SelectTrigger
                id="edit-listing-category"
                className="w-full"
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
              disabled={isDisabled || isLocked}
              className="flex h-9 items-center gap-6"
            >
              <label
                htmlFor="edit-listing-type-paid"
                className="flex cursor-pointer items-center gap-2 text-sm"
              >
                <RadioGroupItem id="edit-listing-type-paid" value="paid" />
                <span>Dijual</span>
              </label>
              <label
                htmlFor="edit-listing-type-free"
                className="flex cursor-pointer items-center gap-2 text-sm"
              >
                <RadioGroupItem id="edit-listing-type-free" value="free" />
                <span>Gratis</span>
              </label>
            </RadioGroup>
          )}
        />
        <FieldError errors={[errors.listingType]} />
      </Field>
    </div>

    <Field data-invalid={Boolean(errors.description)}>
      <FieldLabel htmlFor="edit-listing-description">
        Deskripsi Barang
      </FieldLabel>
      <Textarea
        id="edit-listing-description"
        rows={4}
        disabled={isDisabled}
        aria-invalid={Boolean(errors.description)}
        {...register("description")}
      />
      <FieldError errors={[errors.description]} />
    </Field>
  </section>
);

interface EditListingPricingSectionProps {
  register: UseFormRegister<UpdateListingInput>;
  errors: FieldErrors<UpdateListingInput>;
  listingType: ListingType;
  isDisabled: boolean;
  isLocked: boolean;
}

const EditListingPricingSection = ({
  register,
  errors,
  listingType,
  isDisabled,
  isLocked,
}: EditListingPricingSectionProps) => (
  <section className="border-border bg-card space-y-4 rounded-xl border p-4 sm:p-5">
    <h2 className="text-sm font-semibold">Stok & Harga</h2>

    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
      <Field data-invalid={Boolean(errors.stockQuantity)}>
        <FieldLabel htmlFor="edit-listing-stock">Jumlah Stok</FieldLabel>
        <Input
          id="edit-listing-stock"
          type="number"
          min={0}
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
        <FieldLabel htmlFor="edit-listing-unit">Satuan</FieldLabel>
        <Input
          id="edit-listing-unit"
          disabled={isDisabled || isLocked}
          aria-invalid={Boolean(errors.unit)}
          {...register("unit")}
        />
        <FieldError errors={[errors.unit]} />
      </Field>

      {listingType === "paid" && (
        <Field data-invalid={Boolean(errors.pricePerUnit)}>
          <FieldLabel htmlFor="edit-listing-price">
            Harga per Satuan (Rp)
          </FieldLabel>
          <Input
            id="edit-listing-price"
            type="number"
            min={1}
            step={1}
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

interface EditListingFormProps {
  listing: SupplierListingDetail;
}

export const EditListingForm = ({ listing }: EditListingFormProps) => {
  const router = useRouter();

  const [photos, setPhotos] = useState<UploadedListingPhoto[]>(() =>
    toUploadedPhotos(listing),
  );

  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    control,
    handleSubmit,
    setValue,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<UpdateListingInput>({
    resolver: zodResolver(updateListingSchema),
    defaultValues: {
      listingId: listing.id,
      expectedVersion: listing.version,
      category: listing.category,
      listingType: listing.listingType,
      title: listing.title,
      description: listing.description,
      stockQuantity: listing.stockQuantity,
      unit: listing.unit,
      pricePerUnit: listing.pricePerUnit ?? undefined,
      regencyId: listing.regencyId,
      districtId: listing.districtId,
      photos: listing.photos.map((photo) => ({
        storageKey: photo.storageKey,
        mimeType: photo.mimeType,
        sizeBytes: photo.sizeBytes,
      })),
    },
  });

  const listingType = useWatch({ control, name: "listingType" });
  const isDisabled = isSubmitting || listing.status === "closed";
  const isLocked = listing.hasActiveTransactions;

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

  const onSubmit = async (data: UpdateListingInput) => {
    setServerError(null);

    const payload: UpdateListingInput = {
      ...data,
      pricePerUnit: data.listingType === "paid" ? data.pricePerUnit : null,
    };

    const result = await updateListingAction(payload);

    if (!result.ok) {
      if (result.error.code === "STALE_VERSION") {
        const parsedDetails = staleVersionDetailsSchema.safeParse(
          result.error.details,
        );

        if (parsedDetails.success) {
          if (parsedDetails.data.currentStockQuantity !== undefined) {
            setValue("stockQuantity", parsedDetails.data.currentStockQuantity, {
              shouldValidate: true,
            });
          }

          if (parsedDetails.data.currentVersion !== undefined) {
            setValue("expectedVersion", parsedDetails.data.currentVersion);
          }
        }
      }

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
        title: "Gagal menyimpan perubahan",
        description: result.error.message,
        type: "error",
      });

      return;
    }

    toast.add({
      title: "Postingan diperbarui",
      description: `Perubahan pada "${result.data.title}" telah disimpan.`,
      type: "success",
    });

    router.push("/supplier/listings");
    router.refresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-lg font-semibold tracking-tight">
            Edit Postingan
          </h1>
          <p className="text-muted-foreground text-sm">
            Perbarui detail barang, stok, atau harga postingan Anda.
          </p>
        </div>

        <Link
          href="/supplier/listings"
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Kembali ke Postingan Saya
        </Link>
      </div>

      <EditListingAlerts
        isClosed={listing.status === "closed"}
        isLocked={isLocked}
        serverError={serverError}
      />

      <form
        onSubmit={(event) => {
          void handleSubmit(onSubmit)(event);
        }}
        noValidate
        className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start"
      >
        <div className="space-y-5 lg:col-span-8">
          <EditListingDetailsSection
            register={register}
            control={control}
            errors={errors}
            isDisabled={isDisabled}
            isLocked={isLocked}
            onListingTypeChange={handleListingTypeChange}
          />

          <EditListingPricingSection
            register={register}
            errors={errors}
            listingType={listingType}
            isDisabled={isDisabled}
            isLocked={isLocked}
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

        <div className="flex justify-end gap-2 lg:col-span-8">
          <Link
            href="/supplier/listings"
            className={buttonVariants({ variant: "outline", size: "lg" })}
          >
            Batal
          </Link>
          <Button type="submit" size="lg" disabled={isDisabled}>
            {isSubmitting ? "Menyimpan..." : "Simpan Perubahan"}
          </Button>
        </div>
      </form>
    </div>
  );
};
