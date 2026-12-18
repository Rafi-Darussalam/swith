"use client";

import { FileText, Trash2, Upload } from "lucide-react";
import { useId, useState } from "react";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const ACCEPTED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "application/pdf",
]);

const MAX_FILE_SIZE_BYTES = 4 * 1024 * 1024;
const MAX_FILES = 3;

const uploadErrorSchema = z.object({
  error: z.object({
    message: z.string(),
  }),
});

const uploadResponseSchema = z.object({
  data: z.object({
    fileId: z.uuid(),
  }),
});

type UploadErrorPayload = z.infer<typeof uploadErrorSchema>;

export interface UploadedFileItem {
  id: string;
  name: string;
  size: number;
}

interface FileUploadFieldProps {
  value: UploadedFileItem[];
  onChange: (files: UploadedFileItem[]) => void;
  disabled?: boolean;
  error?: string;
}

const formatFileSize = (bytes: number) => {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const getErrorMessage = (
  payload: UploadErrorPayload | null,
  fallback: string,
) => payload?.error.message ?? fallback;

const readErrorPayload = async (response: Response) => {
  const payload: unknown = await response.json().catch(() => null);
  const parsed = uploadErrorSchema.safeParse(payload);

  return parsed.success ? parsed.data : null;
};

const uploadVerificationFile = async (file: File) => {
  const formData = new FormData();
  formData.append("file", file);

  const response = await fetch("/api/v1/files/verification", {
    method: "POST",
    body: formData,
  });

  if (!response.ok) {
    const errorPayload = await readErrorPayload(response);

    throw new Error(getErrorMessage(errorPayload, "Berkas gagal diunggah."));
  }

  const payload: unknown = await response.json();
  const parsed = uploadResponseSchema.safeParse(payload);

  if (!parsed.success) {
    throw new Error("Respons unggahan tidak valid.");
  }

  return {
    id: parsed.data.data.fileId,
    name: file.name,
    size: file.size,
  } satisfies UploadedFileItem;
};

export const FileUploadField = ({
  value,
  onChange,
  disabled = false,
  error: fieldError,
}: FileUploadFieldProps) => {
  const inputId = useId();
  const [localError, setLocalError] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);

  const uploadFiles = async (selected: File[]) => {
    const results = await Promise.allSettled(
      selected.map(uploadVerificationFile),
    );
    const uploaded = results.flatMap((result) =>
      result.status === "fulfilled" ? [result.value] : [],
    );
    const failedUpload = results.find(
      (result) => result.status === "rejected",
    );

    if (uploaded.length > 0) {
      onChange([...value, ...uploaded]);
    }

    if (failedUpload?.status === "rejected") {
      setLocalError(
        failedUpload.reason instanceof Error
          ? failedUpload.reason.message
          : "Sebagian berkas gagal diunggah. Berkas yang berhasil tetap disimpan.",
      );
    }
  };

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selected = [...(event.target.files ?? [])];
    event.target.value = "";
    setLocalError(null);

    if (selected.length === 0) {
      return;
    }

    if (value.length + selected.length > MAX_FILES) {
      setLocalError(`Maksimal ${MAX_FILES} berkas pendukung.`);

      return;
    }

    for (const file of selected) {
      if (!ACCEPTED_MIME_TYPES.has(file.type)) {
        setLocalError("Format berkas harus JPG, PNG, atau PDF.");

        return;
      }

      if (file.size === 0 || file.size > MAX_FILE_SIZE_BYTES) {
        setLocalError("Ukuran setiap berkas harus 1 byte sampai 4 MB.");

        return;
      }
    }

    setIsUploading(true);
    void uploadFiles(selected).finally(() => {
      setIsUploading(false);
    });
  };

  const removeFile = async (id: string) => {
    try {
      const response = await fetch(
        `/api/v1/files/verification/${encodeURIComponent(id)}`,
        { method: "DELETE" },
      );

      if (!response.ok) {
        const errorPayload = await readErrorPayload(response);

        setLocalError(getErrorMessage(errorPayload, "Berkas gagal dihapus."));

        return;
      }

      onChange(value.filter((item) => item.id !== id));
    } catch (error: unknown) {
      const parsedError = z.instanceof(Error).safeParse(error);

      setLocalError(
        parsedError.success
          ? parsedError.data.message
          : "Berkas gagal dihapus. Silakan coba lagi.",
      );
    }
  };

  const handleRemove = (id: string) => {
    setLocalError(null);
    setIsUploading(true);
    void removeFile(id).finally(() => {
      setIsUploading(false);
    });
  };

  const displayError = localError ?? fieldError;
  const hasError = Boolean(displayError);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <label htmlFor={inputId} className="text-sm font-medium">
          Berkas Pendukung Identitas Usaha
        </label>
        <span className="text-muted-foreground text-xs">
          {value.length}/{MAX_FILES} berkas
        </span>
      </div>

      <p className="text-muted-foreground text-xs">
        Unggah 1–3 foto tempat usaha atau dokumen usaha (misalnya NIB) berformat
        JPG, PNG, atau PDF (maks. 4 MB/berkas).{" "}
        <span className="text-foreground font-medium">
          KTP pribadi tidak diminta.
        </span>
      </p>

      <label
        htmlFor={inputId}
        className={cn(
          "border-border bg-muted/30 hover:bg-muted/50 flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border px-4 py-5 text-center transition-colors",
          (disabled || isUploading) && "pointer-events-none opacity-60",
          hasError && "border-destructive ring-destructive/20 ring-3",
        )}
      >
        <Upload className="text-muted-foreground size-5" aria-hidden="true" />
        <span className="text-sm font-medium">
          {isUploading ? "Mengunggah berkas..." : "Pilih berkas"}
        </span>
        <span className="text-muted-foreground text-xs">
          JPG, PNG, atau PDF (maks. 4 MB)
        </span>
        <input
          id={inputId}
          type="file"
          accept=".jpg,.jpeg,.png,.pdf"
          multiple
          disabled={disabled || isUploading || value.length >= MAX_FILES}
          onChange={(event) => {
            handleFileSelect(event);
          }}
          className="sr-only"
        />
      </label>

      {value.length > 0 && (
        <ul className="space-y-2">
          {value.map((file) => (
            <li
              key={file.id}
              className="border-border bg-card flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm"
            >
              <div className="flex min-w-0 items-center gap-2">
                <FileText
                  className="text-muted-foreground size-4 shrink-0"
                  aria-hidden="true"
                />
                <span className="truncate font-medium">{file.name}</span>
                <span className="text-muted-foreground shrink-0 text-xs">
                  ({formatFileSize(file.size)})
                </span>
              </div>
              {!disabled && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label={`Hapus ${file.name}`}
                  disabled={isUploading}
                  onClick={() => {
                    handleRemove(file.id);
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
