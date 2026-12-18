import Link from "next/link";

import { Button } from "@/components/ui/button";

const VerificationNotFound = () => (
  <div className="flex flex-col items-center gap-3 py-16 text-center">
    <h1 className="text-lg font-semibold">Pengajuan tidak ditemukan</h1>
    <p className="text-muted-foreground max-w-sm text-sm">
      Pengajuan verifikasi ini tidak ada atau tautannya tidak valid.
    </p>
    <Button
      nativeButton={false}
      render={<Link href="/admin/verifications" />}
      variant="outline"
    >
      Kembali ke antrean
    </Button>
  </div>
);

export default VerificationNotFound;
