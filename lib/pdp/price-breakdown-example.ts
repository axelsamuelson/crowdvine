/**
 * Camille example line under “Vad priset innehåller”.
 * Built from the bottle price actually shown (shared-pallet list unit).
 *
 * Shared: 6 × price + 99
 * Direct: 6 × directBoxUnitPriceSek(price) + 149
 * (same whole-kronor rounding as checkout / direct-box helpers)
 */

import {
  DIRECT_BOX_DEFAULT_SHIPPING_PER_BOX_ORE,
  DIRECT_BOX_PACK_BOTTLES,
  directBoxUnitPriceSek,
} from "@/lib/commerce/direct-box-pricing";
import type { AppLocale } from "@/lib/i18n/locale";

/** Shared-pallet flat shipping incl. VAT (SEK). */
export const SHARED_PALLET_SHIPPING_SEK = 99;

const NBSP = "\u00a0";

export type PriceBreakdownExampleFigures = {
  bottleSek: number;
  directBottleSek: number;
  sharedTotalSek: number;
  directTotalSek: number;
  sharedShippingSek: number;
  directShippingSek: number;
  packBottles: number;
};

export function computePriceBreakdownExampleFigures(
  bottlePriceSek: number,
): PriceBreakdownExampleFigures | null {
  if (!Number.isFinite(bottlePriceSek) || bottlePriceSek <= 0) return null;
  const bottleSek = Math.round(bottlePriceSek);
  const directBottleSek = directBoxUnitPriceSek(bottleSek);
  const sharedShippingSek = SHARED_PALLET_SHIPPING_SEK;
  const directShippingSek = Math.round(
    DIRECT_BOX_DEFAULT_SHIPPING_PER_BOX_ORE / 100,
  );
  const packBottles = DIRECT_BOX_PACK_BOTTLES;
  return {
    bottleSek,
    directBottleSek,
    sharedTotalSek: packBottles * bottleSek + sharedShippingSek,
    directTotalSek: packBottles * directBottleSek + directShippingSek,
    sharedShippingSek,
    directShippingSek,
    packBottles,
  };
}

function formatAmountSek(amount: number, locale: AppLocale): string {
  const whole = Math.round(amount);
  if (locale === "en") {
    return new Intl.NumberFormat("en-US", {
      maximumFractionDigits: 0,
      minimumFractionDigits: 0,
    }).format(whole);
  }
  return new Intl.NumberFormat("sv-SE", {
    maximumFractionDigits: 0,
    minimumFractionDigits: 0,
  })
    .format(whole)
    .replace(/ /g, NBSP);
}

/** Params for product.pdp.priceBreakdownExample message placeholders. */
export function priceBreakdownExampleParams(
  bottlePriceSek: number,
  locale: AppLocale,
): Record<string, string | number> | null {
  const f = computePriceBreakdownExampleFigures(bottlePriceSek);
  if (!f) return null;
  return {
    packBottles: f.packBottles,
    bottle: formatAmountSek(f.bottleSek, locale),
    sharedTotal: formatAmountSek(f.sharedTotalSek, locale),
    sharedShipping: formatAmountSek(f.sharedShippingSek, locale),
    directBottle: formatAmountSek(f.directBottleSek, locale),
    directTotal: formatAmountSek(f.directTotalSek, locale),
    directShipping: formatAmountSek(f.directShippingSek, locale),
  };
}
