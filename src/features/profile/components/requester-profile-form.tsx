"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2, Phone, User } from "lucide-react";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  REQUESTER_TYPES,
  requesterProfileSchema,
} from "@/shared/schemas/profile";
import type { RequesterProfileInput } from "@/shared/schemas/profile";

import { RegionSelectFields } from "./region-select-fields";

const REQUESTER_TYPE_LABELS: Record<(typeof REQUESTER_TYPES)[number], string> =
  {
    umkm: "UMKM",
    pengrajin: "Pengrajin",
    pengepul: "Pengepul",
    lainnya: "Lainnya",
  };

export const RequesterProfileForm = () => {
  const [submitSuccess, setSubmitSuccess] = useState(false);

  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RequesterProfileInput>({
    resolver: zodResolver(requesterProfileSchema),
    defaultValues: {
      name: "",
      requesterType: undefined,
      regencyId: "",
      districtId: "",
      whatsapp: "",
    },
  });

  const onSubmit = () => {
    setSubmitSuccess(true);
  };

  return (
    <div className="space-y-6">
      <div className="border-border flex items-center gap-3.5 border-b pb-5">
        <div className="border-border bg-muted/50 text-foreground flex size-11 shrink-0 items-center justify-center rounded-xl border">
          <User className="size-5" aria-hidden="true" />
        </div>
        <div>
          <h1 className="text-lg font-semibold tracking-tight">
            Profil Peminta
          </h1>
          <p className="text-muted-foreground text-xs">
            Lengkapi profil untuk memesan atau meminta barang
          </p>
        </div>
      </div>

      {submitSuccess && (
        <Alert>
          <CheckCircle2 className="text-primary size-4" />
          <AlertTitle>Profil Tersimpan</AlertTitle>
          <AlertDescription>
            Profil Anda sudah aktif untuk transaksi.
          </AlertDescription>
        </Alert>
      )}

      <form
        onSubmit={(e) => {
          void handleSubmit(onSubmit)(e);
        }}
        className="space-y-6"
      >
        <section className="border-border bg-card space-y-4 rounded-xl border p-4 sm:p-5">
          <div>
            <h2 className="text-sm font-semibold">Identitas Peminta</h2>
            <p className="text-muted-foreground text-xs">
              Profil peminta tidak ditampilkan di halaman publik.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field data-invalid={Boolean(errors.name)}>
              <FieldLabel htmlFor="requester-name">
                Nama Usaha / Pengrajin
              </FieldLabel>
              <Input
                aria-invalid={Boolean(errors.name)}
                id="requester-name"
                placeholder="Contoh: Studio Kayu Raka"
                {...register("name")}
              />
              <FieldError errors={[errors.name]} />
            </Field>

            <Field data-invalid={Boolean(errors.requesterType)}>
              <FieldLabel htmlFor="requester-type">Jenis Peminta</FieldLabel>
              <Controller
                name="requesterType"
                control={control}
                render={({ field }) => (
                  <Select
                    value={field.value ?? ""}
                    onValueChange={(value) => {
                      field.onChange(value);
                    }}
                  >
                    <SelectTrigger
                      id="requester-type"
                      aria-invalid={Boolean(errors.requesterType)}
                    >
                      <SelectValue placeholder="Pilih jenis peminta" />
                    </SelectTrigger>
                    <SelectContent>
                      {REQUESTER_TYPES.map((type) => (
                        <SelectItem key={type} value={type}>
                          {REQUESTER_TYPE_LABELS[type]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              <FieldError errors={[errors.requesterType]} />
            </Field>
          </div>
        </section>

        <section className="border-border bg-card space-y-4 rounded-xl border p-4 sm:p-5">
          <div>
            <h2 className="text-sm font-semibold">Lokasi & Kontak</h2>
            <p className="text-muted-foreground text-xs">
              Digunakan untuk koordinasi pengambilan atau pengiriman barang.
            </p>
          </div>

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
                    regencyError={errors.regencyId?.message}
                    districtError={errors.districtId?.message}
                  />
                )}
              />
            )}
          />

          <Field data-invalid={Boolean(errors.whatsapp)}>
            <FieldLabel htmlFor="requester-whatsapp">
              <Phone
                className="text-muted-foreground size-3.5"
                aria-hidden="true"
              />
              Nomor WhatsApp
            </FieldLabel>
            <Input
              id="requester-whatsapp"
              type="tel"
              placeholder="081234567890 atau +6281234567890"
              aria-invalid={Boolean(errors.whatsapp)}
              {...register("whatsapp")}
            />
            <FieldError errors={[errors.whatsapp]} />
          </Field>
        </section>

        <div className="flex justify-end">
          <Button type="submit" size="lg" disabled={isSubmitting}>
            Simpan Profil
          </Button>
        </div>
      </form>
    </div>
  );
};
