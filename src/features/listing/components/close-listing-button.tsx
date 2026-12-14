"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { closeListingAction } from "@/modules/listing/actions";

interface CloseListingButtonProps {
  listingId: string;
  listingTitle: string;
}

export const CloseListingButton = ({
  listingId,
  listingTitle,
}: CloseListingButtonProps) => {
  const router = useRouter();
  const [isConfirming, setIsConfirming] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleClose = async () => {
    if (isSubmitting) {
      return;
    }

    setIsSubmitting(true);

    let result: Awaited<ReturnType<typeof closeListingAction>>;

    try {
      result = await closeListingAction({ listingId });
    } catch {
      setIsSubmitting(false);
      toast.add({
        title: "Gagal menutup postingan",
        description: "Terjadi kesalahan saat menutup postingan.",
        type: "error",
      });

      return;
    }

    setIsSubmitting(false);

    if (!result.ok) {
      toast.add({
        title: "Gagal menutup postingan",
        description: result.error.message,
        type: "error",
      });

      return;
    }

    setIsConfirming(false);

    const rejectedNote =
      result.data.rejectedFreeRequestCount > 0
        ? ` ${result.data.rejectedFreeRequestCount} permintaan menunggu ditolak otomatis.`
        : "";

    toast.add({
      title: "Postingan ditutup",
      description: `"${listingTitle}" tidak lagi tampil di daftar publik.${rejectedNote}`,
      type: "success",
    });

    router.refresh();
  };

  if (isConfirming) {
    return (
      <div className="flex items-center gap-1.5">
        <Button
          type="button"
          size="sm"
          variant="destructive"
          disabled={isSubmitting}
          onClick={() => {
            void handleClose();
          }}
        >
          {isSubmitting ? "Menutup..." : "Ya, Tutup"}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={isSubmitting}
          onClick={() => {
            setIsConfirming(false);
          }}
        >
          Batal
        </Button>
      </div>
    );
  }

  return (
    <Button
      type="button"
      size="sm"
      variant="destructive"
      onClick={() => {
        setIsConfirming(true);
      }}
    >
      Tutup Postingan
    </Button>
  );
};
