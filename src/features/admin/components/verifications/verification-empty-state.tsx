import { InboxIcon } from "lucide-react";

export const VerificationEmptyState = ({
  filtered = false,
}: {
  filtered?: boolean;
}) => (
  <div className="flex flex-col items-center gap-2 py-12 text-center">
    <InboxIcon aria-hidden className="text-muted-foreground size-8" />
    <p className="font-medium">
      {filtered
        ? "Tidak ada pengajuan dengan jenis ini"
        : "Antrean verifikasi kosong"}
    </p>
    <p className="text-muted-foreground max-w-sm text-sm">
      Pengajuan profil Pemasok yang baru dikirim akan muncul di sini.
    </p>
  </div>
);
