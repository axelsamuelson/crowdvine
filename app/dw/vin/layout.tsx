import { ShopLayoutShell } from "@/components/shop/shop-layout-shell";

export const dynamic = "force-dynamic";

export default function DirtyWineVinLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <ShopLayoutShell isB2BSite>{children}</ShopLayoutShell>;
}
