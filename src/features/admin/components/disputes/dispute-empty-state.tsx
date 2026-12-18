import { ScaleIcon } from "lucide-react";

export const DisputeEmptyState = ({
  filtered = false,
}: {
  filtered?: boolean;
}) => (
  <div className="flex flex-col items-center gap-2 py-12 text-center">
    <ScaleIcon aria-hidden className="text-muted-foreground size-8" />
    <p className="font-medium">
      {filtered
        ? "Tidak ada sengketa dengan status ini"
        : "Belum ada laporan sengketa"}
    </p>
    <p className="text-muted-foreground max-w-sm text-sm">
      Laporan masalah pesanan berbayar yang dikirim oleh Peminta akan tampil di
      sini.
    </p>
  </div>
);
