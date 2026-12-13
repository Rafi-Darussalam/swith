"use client";

import { Image as ImageIcon, Loader2, Trash2, Upload } from "lucide-react";
import { useId, useState } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  LISTING_PHOTO_MAX_COUNT,
  LISTING_PHOTO_MAX_SIZE_BYTES,
  LISTING_PHOTO_MIME_TYPES,
  listingPhotoInputSchema,
} from "@/shared/schemas/listing";
import type { ListingPhotoInput } from "@/shared/schemas/listing";

const ACCEPTED_MIME_TYPES = new Set<string>(LISTING_PHOTO_MIME_TYPES);
const BYTES_PER_KB = 1024;
const BYTES_PER_MB = BYTES_PER_KB * BYTES_PER_KB;

export interface UploadedListingPhoto extends ListingPhotoInput {
  name: string;
}

interface ListingPhotoUploadFieldProps {
  value: UploadedListingPhoto[];
  onChange: (photos: UploadedListingPhoto[]) => void;
  disabled?: boolean;
  error?: string;
}

const formatFileSize = (bytes: number) => {
  if (bytes < BYTES_PER_MB) {
    return `${Math.max(1, Math.round(bytes / BYTES_PER_KB))} KB`;
  }

  return `${(bytes / BYTES_PER_MB).toFixed(1)} MB`;
};

const extractErrorMessage = (body: unknown) => {
  if (typeof body !== "object" || body === null || !("error" in body)) {
    return null;
  }

  const errorObj = body.error;

  if (
    typeof errorObj === "object" &&
    errorObj !== null &&
    "message" in errorObj &&
    typeof errorObj.message === "string"
  ) {
    return errorObj.message;
  }

  return null;
};

const uploadSinglePhoto = async (file: File) => {
  const formData = new FormData();
  formData.append("file", file);

  const response = await fetch("/api/v1/files/listing-photos", {
    method: "POST",
    body: formData,
  });

  const body: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(
      extractErrorMessage(body) ?? "Gagal mengunggah foto barang."
    );
  }

  if (typeof body !== "object" || body === null || !("data" in body)) {
    throw new Error("Respons unggah foto tidak valid.");
  }

  const dataObj = body.data;

  if (typeof dataObj !== "object" || dataObj === null) {
    throw new Error("Respons unggah foto tidak valid.");
  }

  const parsed = listingPhotoInputSchema.safeParse({
    storageKey: "storageKey" in dataObj ? dataObj.storageKey : undefined,
    mimeType: "mimeType" in dataObj ? dataObj.mimeType : undefined,
    sizeBytes: "sizeBytes" in dataObj ? dataObj.sizeBytes : undefined,
  });

  if (!parsed.success) {
    throw new Error("Data foto dari server tidak valid.");
  }

  return {
    ...parsed.data,
    name: file.name,
  } satisfies UploadedListingPhoto;
};

export const ListingPhotoUploadField = ({
  value,
  onChange,
  disabled = false,
  error,
}: ListingPhotoUploadFieldProps) => {
  const inputId = useId();
  const [localError, setLocalError] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);

  const handleFileSelect = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const selected = [...(event.target.files ?? [])];
    event.target.value = "";
    setLocalError(null);

    if (selected.length === 0) {
      return;
    }

    if (value.length + selected.length > LISTING_PHOTO_MAX_COUNT) {
      setLocalError(`Maksimal ${LISTING_PHOTO_MAX_COUNT} foto barang.`);

      return;
    }

    for (const file of selected) {
      if (!ACCEPTED_MIME_TYPES.has(file.type)) {
        setLocalError("Format foto harus JPG atau PNG.");

        return;
      }

      if (file.size > LISTING_PHOTO_MAX_SIZE_BYTES) {
        setLocalError("Ukuran setiap foto maksimal 4 MB.");

        return;
      }
    }

    setIsUploading(true);

    try {
      const uploadedPhotos: UploadedListingPhoto[] = [];

      for (const file of selected) {
        const uploaded = await uploadSinglePhoto(file);
        uploadedPhotos.push(uploaded);
      }

      onChange([...value, ...uploadedPhotos]);
    } catch (uploadError) {
      setLocalError(
        uploadError instanceof Error
          ? uploadError.message
          : "Gagal mengunggah foto barang."
      );
    } finally {
      setIsUploading(false);
    }
  };

  const handleRemove = (storageKey: string) => {
    setLocalError(null);
    onChange(value.filter((item) => item.storageKey !== storageKey));
  };

  const displayError = localError ?? error;
  const hasError = Boolean(displayError);
  const isInputDisabled =
    disabled || isUploading || value.length >= LISTING_PHOTO_MAX_COUNT;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <label htmlFor={inputId} className="text-sm font-medium">
          Foto Barang
        </label>
        <span className="text-muted-foreground text-xs">
          {value.length}/{LISTING_PHOTO_MAX_COUNT} foto
        </span>
      </div>

      <p className="text-muted-foreground text-xs">
        Unggah 1–5 foto barang berformat JPG atau PNG (maks. 4 MB/foto).
      </p>

      <label
        htmlFor={inputId}
        className={cn(
          "border-border bg-muted/30 hover:bg-muted/50 flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border px-4 py-5 text-center transition-colors",
          isInputDisabled && "pointer-events-none opacity-60",
          hasError && "border-destructive ring-destructive/20 ring-3"
        )}
      >
        {isUploading ? (
          <Loader2
            className="text-muted-foreground size-5 animate-spin"
            aria-hidden="true"
          />
        ) : (
          <Upload
            className="text-muted-foreground size-5"
            aria-hidden="true"
          />
        )}
        <span className="text-sm font-medium">
          {isUploading ? "Mengunggah foto..." : "Pilih foto barang"}
        </span>
        <span className="text-muted-foreground text-xs">
          JPG atau PNG (maks. 4 MB)
        </span>
        <input
          id={inputId}
          type="file"
          accept=".jpg,.jpeg,.png"
          multiple
          disabled={isInputDisabled}
          onChange={(event) => {
            void handleFileSelect(event);
          }}
          className="sr-only"
        />
      </label>

      {value.length > 0 && (
        <ul className="space-y-2">
          {value.map((photo) => (
            <li
              key={photo.storageKey}
              className="border-border bg-card flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm"
            >
              <div className="flex min-w-0 items-center gap-2">
                <ImageIcon
                  className="text-muted-foreground size-4 shrink-0"
                  aria-hidden="true"
                />
                <span className="truncate font-medium">{photo.name}</span>
                <span className="text-muted-foreground shrink-0 text-xs">
                  ({formatFileSize(photo.sizeBytes)})
                </span>
              </div>
              {!disabled && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label={`Hapus ${photo.name}`}
                  onClick={() => {
                    handleRemove(photo.storageKey);
                  }}
                >
                  <Trash2 className="text-destructive size-3.5" />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}

      {hasError && (
        <p className="text-destructive text-xs" role="alert">
          {displayError}
        </p>
      )}
    </div>
  );
};
