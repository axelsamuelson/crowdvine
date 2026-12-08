"use client";

import {
  formatSixBottleBoxAmount,
  sixBottleBoxPriceSekFromProduct,
} from "@/lib/pdp/box-price";
import { useB2BPriceMode } from "@/lib/hooks/use-b2b-price-mode";
import { useTranslations } from "@/lib/hooks/use-translations";
import type { AppLocale } from "@/lib/i18n/locale";
import type { Product } from "@/lib/shopify/types";
import { cn } from "@/lib/utils";

/**
 * Muted tabular “Låda om 6 flaskor: …” above Köp (Inès §12).
 * Sticky buy bar keeps per-bottle price only.
 */
export function PdpBoxPriceLine({
  product,
  locale = "sv",
  className,
}: {
  product: Product;
  locale?: AppLocale;
  className?: string;
}) {
  const { t } = useTranslations();
  const isB2B = useB2BPriceMode();
  if (isB2B) return null;

  const boxSek = sixBottleBoxPriceSekFromProduct(product);
  if (boxSek == null) return null;

  const amount = formatSixBottleBoxAmount(boxSek, locale);

  return (
    <p
      className={cn(
        // Whole line stays on one row at the ~510px two-column breakpoint.
        // mt-1 separates it from the price line above (not a breakdown row).
        "mt-1 whitespace-nowrap text-sm text-muted-foreground tabular-nums",
        className,
      )}
      data-testid="pdp-box-price-line"
    >
      {t("product.pdp.boxOfSixPrice", { amount })}
    </p>
  );
}
