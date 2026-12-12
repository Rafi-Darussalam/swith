"use client";

import { FileText, Trash2, Upload } from "lucide-react";
import { useId, useState } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const ACCEPTED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "application/pdf",
]);

const MAX_FILE_SIZE_BYTES = 4 * 1024 * 1024;
const MAX_FILES = 3;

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

export const FileUploadField = ({
  value,
  onChange,
  disabled = false,
  error,
}: FileUploadFieldProps) => {
  const inputId = useId();
  const [localError, setLocalError] = useState<string | null>(null);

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

    const nextFiles: UploadedFileItem[] = [];

    for (const file of selected) {
      if (!ACCEPTED_MIME_TYPES.has(file.type)) {
        setLocalError("Format berkas harus JPG, PNG, atau PDF.");

        return;
      }

      if (file.size > MAX_FILE_SIZE_BYTES) {
        setLocalError("Ukuran setiap berkas maksimal 4 MB.");

        return;
      }

      nextFiles.push({
        id: `mock-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        name: file.name,
        size: file.size,
      });
    }

    onChange([...value, ...nextFiles]);
  };

  const handleRemove = (id: string) => {
    setLocalError(null);
    onChange(value.filter((item) => item.id !== id));
  };

  const displayError = localError ?? error;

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
          "border-border bg-muted/30 hover:bg-muted/50 flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed px-4 py-5 text-center transition-colors",
          disabled && "pointer-events-none opacity-60",
          displayError !== null &&
            displayError !== undefined &&
            displayError !== "" &&
            "border-destructive"
        )}
      >
        <Upload className="text-muted-foreground size-5" aria-hidden="true" />
        <span className="text-sm font-medium">Pilih berkas</span>
        <span className="text-muted-foreground text-xs">
          JPG, PNG, atau PDF (maks. 4 MB)
        </span>
        <input
          id={inputId}
          type="file"
          accept=".jpg,.jpeg,.png,.pdf"
          multiple
          disabled={disabled || value.length >= MAX_FILES}
          onChange={handleFileSelect}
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

      {displayError !== null &&
        displayError !== undefined &&
        displayError !== "" && (
          <p className="text-destructive text-xs" role="alert">
            {displayError}
          </p>
        )}
    </div>
  );
};
