import { MobileDock } from "@/components/shared/mobile-dock";
import { SiteHeader } from "@/components/shared/site-header";

export default function MainLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="bg-muted/40 min-h-dvh">
      <SiteHeader />
      <div className="border-border bg-background mt-14 flex min-h-[calc(100dvh-3.5rem)] flex-col rounded-t-2xl border">
        <main className="flex-1">{children}</main>
        <MobileDock />
      </div>
    </div>
  );
}
