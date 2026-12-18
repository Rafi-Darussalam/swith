import { DownloadIcon, FileIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { VerificationFileLink } from "@/modules/profile/verification-service";

import { formatFileSize, formatMimeType } from "../../lib/format";

export const VerificationDocuments = ({
  files,
}: {
  files: VerificationFileLink[];
}) => (
  <Card>
    <CardHeader>
      <CardTitle>Dokumen verifikasi</CardTitle>
    </CardHeader>
    <CardContent>
      {files.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          Pengajuan ini tidak menyertakan dokumen.
        </p>
      ) : (
        <ul className="divide-y">
          {files.map((file, index) => (
            <li
              className="flex items-center justify-between gap-4 py-3"
              key={file.fileId}
            >
              <div className="flex min-w-0 items-center gap-3">
                <FileIcon
                  aria-hidden
                  className="text-muted-foreground size-5"
                />
                <div>
                  <div className="font-medium">Dokumen {index + 1}</div>
                  <div className="text-muted-foreground text-xs">
                    {formatMimeType(file.mimeType)} ·{" "}
                    {formatFileSize(file.sizeBytes)}
                  </div>
                </div>
              </div>
              <Button
                aria-label={`Unduh dokumen ${index + 1}`}
                nativeButton={false}
                render={<a download href={file.downloadPath} />}
                size="sm"
                variant="outline"
              >
                <DownloadIcon />
                Unduh
              </Button>
            </li>
          ))}
        </ul>
      )}
    </CardContent>
  </Card>
);
