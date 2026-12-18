"use client";

import { LogOutIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "@/components/ui/toast";
import { authClient } from "@/lib/auth-client";

export interface AdminIdentity {
  name: string;
  email: string;
  image: string | null;
}

const getInitial = (name: string) => name.trim().charAt(0).toUpperCase() || "A";

const notifyLogoutFailed = (description: string) => {
  toast.add({ title: "Logout gagal", description, type: "error" });
};

export const NavUser = ({ admin }: { admin: AdminIdentity }) => {
  const router = useRouter();
  const [isSigningOut, setIsSigningOut] = useState(false);

  const handleSignOut = async () => {
    if (isSigningOut) {
      return;
    }

    setIsSigningOut(true);

    try {
      const result = await authClient.signOut();

      if (result.error) {
        notifyLogoutFailed("Sesi belum dapat diakhiri. Silakan coba lagi.");
        setIsSigningOut(false);

        return;
      }

      router.replace("/login");
      router.refresh();
    } catch {
      notifyLogoutFailed(
        "Tidak dapat terhubung ke layanan. Silakan coba lagi.",
      );
      setIsSigningOut(false);
    }
  };

  const avatar = (
    <Avatar className="isolate size-8">
      {admin.image !== null && <AvatarImage alt="" src={admin.image} />}
      <AvatarFallback>{getInitial(admin.name)}</AvatarFallback>
    </Avatar>
  );

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Buka menu akun ${admin.name}`}
        render={
          <Button className="rounded-full" size="icon-sm" variant="ghost" />
        }
      >
        {avatar}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="pointer-events-none">
            <div className="flex items-center gap-2">
              {avatar}
              <div className="min-w-0">
                <div className="text-foreground truncate font-medium">
                  {admin.name}
                </div>
                <div className="text-muted-foreground truncate text-xs">
                  {admin.email}
                </div>
              </div>
            </div>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem
            disabled={isSigningOut}
            onClick={handleSignOut}
            variant="destructive"
          >
            <LogOutIcon />
            {isSigningOut ? "Keluar..." : "Keluar"}
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
