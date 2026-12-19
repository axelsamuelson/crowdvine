"use client";

import { useGuideStockLabel } from "@/components/guides/systembolaget-store-stock-context";
import type { GuideStockLabelVariant, GuideStockLevel } from "@/lib/systembolaget/guide-store-stock-ui";
import { cn } from "@/lib/utils";

function StockStatusDot({ level }: { level: GuideStockLevel }) {
  if (level === "full") {
    return (
      <span
        aria-hidden
        className="size-[7px] shrink-0 rounded-full bg-foreground"
      />
    );
  }
  if (level === "hollow") {
    return (
      <span
        aria-hidden
        className="size-[7px] shrink-0 rounded-full border border-foreground bg-transparent"
      />
    );
  }
  // Half-filled: left half solid, right hollow.
  return (
    <span
      aria-hidden
      className="relative size-[7px] shrink-0 overflow-clip rounded-full border border-foreground"
    >
      <span className="absolute inset-y-0 left-0 w-1/2 bg-foreground" />
    </span>
  );
}

/**
 * Neutral gray outline stock label (Inès §12.6). No fill, no traffic-light colors.
 * Renders nothing when store stock is off or the product has no stock data.
 */
export function SystembolagetStoreStockLabel({
  productId,
  variant,
  className,
}: {
  /** `systembolaget_products.product_id` (not article / product_number). */
  productId: string | null | undefined;
  variant: GuideStockLabelVariant;
  className?: string;
}) {
  const label = useGuideStockLabel(productId, variant);
  if (!label || !label.text) return null;

  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center gap-1.5 rounded border border-muted px-1.5 py-0.5 text-[11.5px] leading-snug text-muted-foreground",
        className,
      )}
    >
      <StockStatusDot level={label.level} />
      <span className="min-w-0 whitespace-normal">{label.text}</span>
    </span>
  );
}
