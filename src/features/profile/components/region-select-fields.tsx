"use client";

import { useEffect, useId, useState } from "react";
import { z } from "zod";

import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const regionResponseSchema = z.object({
  data: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      districts: z.array(
        z.object({
          id: z.string(),
          name: z.string(),
        })
      ),
    })
  ),
});

type Region = z.infer<typeof regionResponseSchema>["data"][number];

interface RegionSelectFieldsProps {
  regencyId: string;
  districtId: string;
  onRegencyChange: (value: string) => void;
  onDistrictChange: (value: string) => void;
  disabled?: boolean;
  regencyError?: string;
  districtError?: string;
}

export const RegionSelectFields = ({
  regencyId,
  districtId,
  onRegencyChange,
  onDistrictChange,
  disabled = false,
  regencyError,
  districtError,
}: RegionSelectFieldsProps) => {
  const regencySelectId = useId();
  const districtSelectId = useId();
  const [regions, setRegions] = useState<Region[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    const loadRegions = async () => {
      try {
        const response = await fetch("/api/v1/regions", {
          signal: controller.signal,
        });

        if (!response.ok) {
          setLoadError("Daftar wilayah gagal dimuat.");
          setIsLoading(false);

          return;
        }

        const payload: unknown = await response.json();
        const parsed = regionResponseSchema.safeParse(payload);

        if (controller.signal.aborted) {
          return;
        }

        if (parsed.success) {
          setRegions(parsed.data.data);
          setLoadError(null);
        } else {
          setLoadError("Respons daftar wilayah tidak valid.");
        }

        setIsLoading(false);
      } catch (error: unknown) {
        if (controller.signal.aborted) {
          return;
        }

        const parsedError = z.instanceof(Error).safeParse(error);

        setLoadError(
          parsedError.success
            ? parsedError.data.message
            : "Daftar wilayah gagal dimuat."
        );
        setIsLoading(false);
      }
    };

    void loadRegions();

    return () => {
      controller.abort();
    };
  }, []);

  const selectedRegency = regions.find((region) => region.id === regencyId);
  const districts = selectedRegency?.districts ?? [];

  return (
    <div className="space-y-2">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field data-invalid={Boolean(regencyError)}>
          <FieldLabel htmlFor={regencySelectId}>Kota / Kabupaten</FieldLabel>
          <Select
            value={regencyId}
            onValueChange={(value) => {
              if (value !== null && value !== "") {
                onRegencyChange(value);
                onDistrictChange("");
              }
            }}
            disabled={disabled || isLoading || loadError !== null}
          >
            <SelectTrigger
              id={regencySelectId}
              aria-invalid={Boolean(regencyError)}
            >
              <SelectValue
                placeholder={
                  isLoading ? "Memuat wilayah..." : "Pilih kota/kabupaten"
                }
              />
            </SelectTrigger>
            <SelectContent>
              {regions.map((regency) => (
                <SelectItem key={regency.id} value={regency.id}>
                  {regency.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FieldError errors={[{ message: regencyError }]} />
        </Field>

        <Field data-invalid={Boolean(districtError)}>
          <FieldLabel htmlFor={districtSelectId}>Kecamatan</FieldLabel>
          <Select
            value={districtId}
            onValueChange={(value) => {
              if (value !== null && value !== "") {
                onDistrictChange(value);
              }
            }}
            disabled={
              disabled || isLoading || loadError !== null || !regencyId
            }
          >
            <SelectTrigger
              id={districtSelectId}
              aria-invalid={Boolean(districtError)}
            >
              <SelectValue
                placeholder={
                  regencyId ? "Pilih kecamatan" : "Pilih kota/kabupaten dulu"
                }
              />
            </SelectTrigger>
            <SelectContent>
              {districts.map((district) => (
                <SelectItem key={district.id} value={district.id}>
                  {district.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FieldError errors={[{ message: districtError }]} />
        </Field>
      </div>
      {loadError !== null && (
        <p className="text-destructive text-xs" role="alert">
          {loadError} Muat ulang halaman untuk mencoba lagi.
        </p>
      )}
    </div>
  );
};
