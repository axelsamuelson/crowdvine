"use client";

import type { ReactNode } from "react";

import { useGuideStockLabel } from "@/components/guides/systembolaget-store-stock-context";

/**
 * Hides the static ORDERVARA / Ordervara chip when a store-stock label is
 * already showing for the same wine (avoids stacked "ORDERVARA" +
 * "Beställ till butik" pills per Inès §12.6).
 */
export function SystembolagetOrderAssortmentGate({
  productId,
  enabled = true,
  children,
}: {
  productId: string | null | undefined;
  /** When false (e.g. Kommande rows), always show the assortment chip. */
  enabled?: boolean;
  children: ReactNode;
}) {
  const stockLabel = useGuideStockLabel(productId, "table");
  if (enabled && stockLabel?.text) return null;
  return <>{children}</>;
}
