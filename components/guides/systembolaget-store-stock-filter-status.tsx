"use client";

import { useSystembolagetStoreStock } from "@/components/guides/systembolaget-store-stock-context";
import { guideStoreStockCopy } from "@/lib/systembolaget/guide-store-stock-ui";

/**
 * Status line + empty state for "Bara viner i lager" (Inès §12.5).
 * Shown only when the filter is active and a place is selected.
 */
export function SystembolagetStoreStockFilterStatus({
  visibleCount,
  totalCount,
}: {
  visibleCount: number;
  totalCount: number;
}) {
  const { locale, enabled, selection, inStockOnly, placeName, setInStockOnly, stock } =
    useSystembolagetStoreStock();

  if (
    !enabled ||
    !selection ||
    !inStockOnly ||
    !placeName ||
    stock.status !== "ready"
  ) {
    return null;
  }

  const copy = guideStoreStockCopy[locale];

  if (visibleCount === 0) {
    return (
      <div className="mt-4 space-y-3">
        <p className="text-sm text-muted-foreground">
          {copy.filterEmpty(placeName)}
        </p>
        <button
          type="button"
          className="inline-flex h-10 items-center justify-center rounded-md border border-border bg-card px-4 text-sm font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2"
          onClick={() => setInStockOnly(false)}
        >
          {copy.showAllWines}
        </button>
      </div>
    );
  }

  return (
    <p className="mt-4 text-sm text-muted-foreground">
      {copy.filterStatus(placeName, visibleCount, totalCount)}
    </p>
  );
}
