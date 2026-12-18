/**
 * Producer-box page display totals for DIRECT delivery.
 * Same bottle markup + shipping path as checkout (no hardcoded 149 / 5%).
 *
 * Catalog input matches cart lines: `b2cWholeKronorFromOre(base_price_cents)`
 * then `directBoxUnitPriceSek` — never markup on fractional kronor.
 */

import { b2cWholeKronorFromOre } from "@/lib/cart/b2c-line-pricing";
import {
  directBoxUnitPriceSek,
  getDirectBoxPriceMarkupPercent,
} from "@/lib/commerce/direct-box-pricing";
import { resolveCustomerShippingQuote } from "@/lib/customer-shipping-pricing";
import type { CustomerShippingRateRow } from "@/lib/customer-shipping-pricing";
import { customerShippingQuoteToSekMajor } from "@/lib/customer-shipping-pricing";
import { PRODUCER_BOX_BOTTLE_COUNT } from "@/lib/producer-boxes/config";
import { directBoxDeliveryCopy } from "@/lib/checkout/shared-pallet-close-delivery-copy";
import type { AppLocale } from "@/lib/i18n/locale";

export type ProducerBoxCatalogSlot = {
  /** Catalog/pallet unit price in öre (gross), before direct markup. */
  priceCents?: number | null;
  quantity: number;
};

export type ProducerBoxDirectTilePrice = {
  /** Catalog/pallet unit before markup (SEK major, whole kronor). */
  catalogUnitSek: number;
  /** Marked-up unit via `directBoxUnitPriceSek` (whole kronor). */
  unitSek: number;
  quantity: number;
  /** Line contribution = unitSek × quantity (matches checkout/card). */
  lineSek: number;
};

export type ProducerBoxDirectDisplay = {
  /** Marked-up box price in SEK major (whole kronor sum of per-bottle rounds). */
  boxPriceSek: number;
  /** Per-slot Direct tile prices; sum of `lineSek` === `boxPriceSek`. */
  tilePrices: ProducerBoxDirectTilePrice[];
  /** Approx per bottle = Math.round(boxPriceSek / 6). */
  perBottleApproxSek: number;
  /** Direct shipping SEK major when quote complete; else null. */
  shippingSek: number | null;
  /** boxPrice + shipping when shipping complete; else null. */
  totalSek: number | null;
  shippingComplete: boolean;
  markupPercent: number;
  bottleCount: number;
  deliveryEta: string;
};

/**
 * Per-slot Direct unit/line prices — same path as checkout cart money:
 * `b2cWholeKronorFromOre(öre)` → `directBoxUnitPriceSek` → × qty.
 * Returns null when any slot lacks a usable catalog price.
 */
export function producerBoxDirectTilePrices(
  slots: readonly ProducerBoxCatalogSlot[],
  markupPercent: number = getDirectBoxPriceMarkupPercent(),
): ProducerBoxDirectTilePrice[] | null {
  const tiles: ProducerBoxDirectTilePrice[] = [];
  for (const slot of slots) {
    if (
      slot.priceCents == null ||
      !Number.isFinite(slot.priceCents) ||
      slot.priceCents < 0
    ) {
      return null;
    }
    // Same binding as PLP/PDP/cart amounts (CFO half-up whole kronor).
    const catalogUnitSek = b2cWholeKronorFromOre(Number(slot.priceCents));
    const quantity = Math.max(0, Math.floor(slot.quantity) || 0);
    const unitSek = directBoxUnitPriceSek(catalogUnitSek, markupPercent);
    tiles.push({
      catalogUnitSek,
      unitSek,
      quantity,
      lineSek: unitSek * quantity,
    });
  }
  return tiles;
}

/**
 * Pure display resolver — same commercial rules as checkout Direct.
 * Pass rate rows from `loadCustomerShippingRates()` on the server.
 * Card total is always the sum of rounded per-bottle Direct prices (tile lines).
 */
export function resolveProducerBoxDirectDisplay(input: {
  slots: readonly ProducerBoxCatalogSlot[];
  countryCode: string;
  rates: readonly CustomerShippingRateRow[];
  locale: AppLocale;
  markupPercent?: number;
}): ProducerBoxDirectDisplay | null {
  const markupPercent =
    input.markupPercent ?? getDirectBoxPriceMarkupPercent();
  const bottles = input.slots.reduce(
    (sum, slot) => sum + Math.max(0, Math.floor(slot.quantity) || 0),
    0,
  );
  if (bottles !== PRODUCER_BOX_BOTTLE_COUNT) return null;

  const tilePrices = producerBoxDirectTilePrices(input.slots, markupPercent);
  if (!tilePrices) return null;

  const boxPriceSek = tilePrices.reduce((sum, tile) => sum + tile.lineSek, 0);

  const quote = resolveCustomerShippingQuote({
    channel: "direct_box",
    countryCode: input.countryCode,
    bottleCount: bottles,
    productSubtotalGrossCents: Math.round(boxPriceSek * 100),
    rates: [...input.rates],
    allowLegacyFallback: false,
  });
  const chargeable =
    quote.complete &&
    (quote.source === "configured_flat" || quote.source === "configured_free");
  const shippingSek = chargeable
    ? customerShippingQuoteToSekMajor(quote)
    : null;
  const totalSek =
    shippingSek != null ? boxPriceSek + shippingSek : null;

  return {
    boxPriceSek,
    tilePrices,
    perBottleApproxSek: Math.round(boxPriceSek / PRODUCER_BOX_BOTTLE_COUNT),
    shippingSek,
    totalSek,
    shippingComplete: chargeable,
    markupPercent,
    bottleCount: bottles,
    deliveryEta: directBoxDeliveryCopy(input.locale === "en" ? "en" : "sv"),
  };
}
