/**
 * PDP “Låda om 6 flaskor” total — 6 × displayed shared-pallet bottle price.
 * Uses the same whole-kronor binding as checkout / getProductListPriceSek.
 */

import { DIRECT_BOX_PACK_BOTTLES } from "@/lib/commerce/direct-box-pricing";
import { getProductListPriceSek } from "@/lib/price-breakdown";
import type { AppLocale } from "@/lib/i18n/locale";

const NBSP = "\u00a0";

/** 6 × shared-pallet bottle price (whole kronor). Null when bottle price unknown. */
export function sixBottleBoxPriceSek(bottlePriceSek: number | null | undefined): number | null {
  if (bottlePriceSek == null || !Number.isFinite(bottlePriceSek) || bottlePriceSek <= 0) {
    return null;
  }
  // Bottle price is already whole kronor; keep integer arithmetic.
  return Math.round(bottlePriceSek) * DIRECT_BOX_PACK_BOTTLES;
}

/** Box total from a catalog product using the same list-price helper as checkout. */
export function sixBottleBoxPriceSekFromProduct(product: {
  priceBreakdown?: { basePriceCents?: number };
  priceRange?: { minVariantPrice?: { amount: string | number } };
}): number | null {
  return sixBottleBoxPriceSek(getProductListPriceSek(product));
}

/**
 * Format a whole-kronor SEK amount so the number never wraps mid-amount.
 * SV: `156\u00a0kr` · EN: `SEK\u00a0156` (Inès D5c bottle/box price style).
 */
export function formatWholeKronorSekAmount(
  amountSek: number,
  locale: AppLocale,
): string {
  const whole = Math.round(amountSek);
  if (locale === "en") {
    const amount = new Intl.NumberFormat("en-US", {
      maximumFractionDigits: 0,
      minimumFractionDigits: 0,
    }).format(whole);
    return `SEK${NBSP}${amount}`;
  }
  const amount = new Intl.NumberFormat("sv-SE", {
    maximumFractionDigits: 0,
    minimumFractionDigits: 0,
  })
    .format(whole)
    // Guard: some environments may emit regular space; force nbsp.
    .replace(/ /g, NBSP);
  return `${amount}${NBSP}kr`;
}

/**
 * Format the box amount so the number never wraps mid-amount.
 * SV: `2\u00a0976 kr` (nbsp thousands). EN: `SEK\u00a02,976` (nbsp after SEK).
 */
export function formatSixBottleBoxAmount(
  amountSek: number,
  locale: AppLocale,
): string {
  return formatWholeKronorSekAmount(amountSek, locale);
}
