/**
 * Producer-box page display totals for DIRECT delivery.
 * Same bottle markup + shipping path as checkout (no hardcoded 149 / 5%).
 */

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
  priceCents: number | null | undefined;
  quantity: number;
};

export type ProducerBoxDirectDisplay = {
  /** Marked-up box price in SEK major (whole kronor sum of per-bottle rounds). */
  boxPriceSek: number;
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
 * Pure display resolver — same commercial rules as checkout Direct.
 * Pass rate rows from `loadCustomerShippingRates()` on the server.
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
  if (
    input.slots.some(
      (slot) =>
        slot.priceCents == null ||
        !Number.isFinite(slot.priceCents) ||
        slot.priceCents < 0,
    )
  ) {
    return null;
  }

  let boxPriceSek = 0;
  for (const slot of input.slots) {
    const catalogUnitSek = Math.round(Number(slot.priceCents)) / 100;
    const qty = Math.max(0, Math.floor(slot.quantity) || 0);
    const unitSek = directBoxUnitPriceSek(catalogUnitSek, markupPercent);
    boxPriceSek += unitSek * qty;
  }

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
    perBottleApproxSek: Math.round(boxPriceSek / PRODUCER_BOX_BOTTLE_COUNT),
    shippingSek,
    totalSek,
    shippingComplete: chargeable,
    markupPercent,
    bottleCount: bottles,
    deliveryEta: directBoxDeliveryCopy(input.locale === "en" ? "en" : "sv"),
  };
}
