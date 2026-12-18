import Link from "next/link";

import { Button } from "@/components/ui/button";

const DisputeNotFound = () => (
  <div className="flex flex-col items-center gap-3 py-16 text-center">
    <h1 className="text-lg font-semibold">Laporan sengketa tidak ditemukan</h1>
    <p className="text-muted-foreground max-w-sm text-sm">
      Laporan sengketa ini tidak ada atau tautannya tidak valid.
    </p>
    <Button
      nativeButton={false}
      render={<Link href="/admin/disputes" />}
      variant="outline"
    >
      Kembali ke daftar sengketa
    </Button>
  </div>
);

export default DisputeNotFound;
