import { ShopLayoutShell } from "@/components/shop/shop-layout-shell";

export const revalidate = 300;

export default async function DirtyWineVinLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <ShopLayoutShell isB2BSite>{children}</ShopLayoutShell>;
}
