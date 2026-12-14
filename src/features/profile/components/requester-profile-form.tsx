"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2, Phone } from "lucide-react";
import { useRouter } from "next/navigation";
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
import { updateRequesterProfileAction } from "@/modules/profile/actions";
import type { RequesterProfileView } from "@/modules/profile/profile-service";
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

const REQUESTER_SERVER_FIELDS = [
  "name",
  "requesterType",
  "regencyId",
  "districtId",
  "whatsapp",
] as const satisfies readonly (keyof RequesterProfileInput)[];

interface RequesterProfileFormProps {
  profile: RequesterProfileView;
}

export const RequesterProfileForm = ({
  profile,
}: RequesterProfileFormProps) => {
  const router = useRouter();
  const [submitSuccess, setSubmitSuccess] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const initialProfile = profile.profile;

  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RequesterProfileInput>({
    resolver: zodResolver(requesterProfileSchema),
    defaultValues: {
      name: initialProfile?.name ?? "",
      requesterType: initialProfile?.requesterType,
      regencyId: initialProfile?.regencyId ?? "",
      districtId: initialProfile?.districtId ?? "",
      whatsapp: initialProfile?.whatsappNumber ?? "",
    },
  });

  const onSubmit = async (data: RequesterProfileInput) => {
    setSubmitSuccess(false);
    setSubmitError(null);

    try {
      const result = await updateRequesterProfileAction(data);

      if (!result.ok) {
        for (const [fieldName, messages] of Object.entries(
          result.error.fieldErrors ?? {},
        )) {
          const [message] = messages;

          const field = REQUESTER_SERVER_FIELDS.find(
            (candidate) => candidate === fieldName,
          );

          if (message !== undefined && field !== undefined) {
            setError(field, { type: "server", message });
          }
        }

        setSubmitError(result.error.message);

        return;
      }

      setSubmitSuccess(true);
      router.refresh();
    } catch {
      setSubmitError(
        "Tidak dapat menghubungi server. Periksa koneksi lalu coba lagi.",
      );
    }
  };

  return (
    <div className="space-y-6">
      <div className="border-border border-b pb-5">
        <h1 className="text-lg font-semibold tracking-tight">Profil Peminta</h1>
        <p className="text-muted-foreground text-xs">
          Lengkapi profil untuk memesan atau meminta barang
        </p>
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

      {submitError !== null && (
        <Alert variant="destructive" role="alert">
          <AlertTitle>Profil gagal disimpan</AlertTitle>
          <AlertDescription>{submitError}</AlertDescription>
        </Alert>
      )}

      <form
        onSubmit={(event) => {
          void handleSubmit(onSubmit)(event);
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

          <div className="grid gap-4 md:grid-cols-2">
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

          <div className="grid gap-4 lg:grid-cols-3">
            <div className="lg:col-span-2">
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
            </div>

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
          </div>
        </section>

        <div className="flex justify-end">
          <Button type="submit" size="lg" disabled={isSubmitting}>
            {isSubmitting ? "Menyimpan..." : "Simpan Profil"}
          </Button>
        </div>
      </form>
    </div>
  );
};
