import { ShopLayoutShell } from "@/components/shop/shop-layout-shell";

export const dynamic = "force-dynamic";

export default function DirtyWineWineLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <ShopLayoutShell isB2BSite>{children}</ShopLayoutShell>;
}
