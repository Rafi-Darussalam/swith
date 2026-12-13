"use client";

import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { authClient } from "@/lib/auth-client";

export const NavUser = () => {
  const router = useRouter();
  const { data: session, isPending } = authClient.useSession();
  const [signingOut, setSigningOut] = useState(false);
  const name = session?.user.name ?? "Admin";
  const email = session?.user.email ?? "";

  const signOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      const result = await authClient.signOut();
      if (result.error) {
        toast.add({ title: "Logout gagal", description: "Sesi belum dapat diakhiri. Silakan coba lagi.", type: "error" });
        return;
      }
      router.replace("/login");
      router.refresh();
    } catch {
      toast.add({ title: "Logout gagal", description: "Tidak dapat terhubung ke layanan. Silakan coba lagi.", type: "error" });
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <div className="flex min-w-0 items-center gap-3">
      <div className="hidden min-w-0 text-right sm:block">
        <p className="truncate text-sm font-medium">{isPending ? "Memuat akun..." : name}</p>
        <p className="text-muted-foreground truncate text-xs">{email}</p>
      </div>
      <Button size="sm" variant="ghost" disabled={signingOut || isPending} onClick={() => void signOut()}>
        <LogOut className="size-4" />
        <span className="hidden sm:inline">{signingOut ? "Keluar..." : "Keluar"}</span>
      </Button>
    </div>
  );
};
