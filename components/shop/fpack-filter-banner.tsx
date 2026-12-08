"use client";

import { useMemo } from "react";
import { X } from "lucide-react";
import {
  parseAsArrayOf,
  parseAsString,
  useQueryState,
} from "nuqs";
import { formatPackingSourceCustomerLabel } from "@/lib/cart/packing-source-display";
import { useTranslations } from "@/lib/hooks/use-translations";
import type { Product } from "@/lib/shopify/types";
import { cn } from "@/lib/utils";

/**
 * When fpack is active: white pill chip (capitalized mixed-box name + clear)
 * and a muted sentence about mixing six bottles in the same box.
 */
export function FpackFilterBanner({
  products,
  className,
}: {
  /** Currently visible (already fpack-filtered) products — used for region label. */
  products: Product[];
  className?: string;
}) {
  const { t, context } = useTranslations();
  const [packingSourceFilters, setPackingSourceFilters] = useQueryState(
    "fpack",
    parseAsArrayOf(parseAsString).withDefault([]),
  );

  const active = packingSourceFilters.length > 0;

  const chipLabel = useMemo(() => {
    if (!active) return null;
    const region =
      products.find((p) => Boolean(p.region?.trim()))?.region ?? null;
    return formatPackingSourceCustomerLabel({
      kind: "wholesaler",
      regions: region ? [region] : [],
      locale: context.locale,
    });
  }, [active, products, context.locale]);

  if (!active || !chipLabel) return null;

  const clearFpack = () => {
    void setPackingSourceFilters(null);
  };

  return (
    <div
      className={cn("mb-4 w-full px-sides md:pr-sides", className)}
      data-testid="fpack-filter-banner"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span
          className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[#c6c6c6] bg-white px-3 py-1.5 text-sm font-medium tracking-[-0.01em] text-foreground"
          data-testid="fpack-filter-chip"
        >
          <span>{chipLabel}</span>
          <button
            type="button"
            className="relative inline-flex size-6 items-center justify-center rounded-full text-muted-foreground hover:text-foreground after:absolute after:left-0 after:right-0 after:top-1/2 after:-translate-y-1/2 after:h-11 after:content-['']"
            aria-label={t("shop.fpackClearAria", { label: chipLabel })}
            onClick={clearFpack}
          >
            <X className="size-4" aria-hidden />
          </button>
        </span>
      </div>
      <p className="mt-2 text-sm text-muted-foreground">
        {t("shop.fpackMixHint")}
      </p>
    </div>
  );
}
