"use client";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

const AdminError = ({ retry }: { error: Error; retry: () => void }) => (
  <Alert variant="destructive">
    <AlertTitle>Data admin gagal dimuat</AlertTitle>
    <AlertDescription className="flex flex-col items-start gap-3">
      Terjadi kesalahan pada server. Silakan coba lagi beberapa saat lagi.
      <Button onClick={retry} size="sm" variant="outline">
        Coba lagi
      </Button>
    </AlertDescription>
  </Alert>
);

export default AdminError;
