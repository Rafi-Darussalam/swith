import { MobileDock } from "@/components/shared/mobile-dock";

export default function MainLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      {children}
      <MobileDock />
    </>
  );
}
