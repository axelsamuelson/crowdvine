import { describe, expect, it } from "vitest";
import { b2cWholeKronorFromOre } from "@/lib/cart/b2c-line-pricing";
import { sumDirectBoxCartMoney } from "@/lib/commerce/direct-box-cart-subtotal";
import {
  directBoxUnitPriceSek,
  getDirectBoxPriceMarkupPercent,
} from "@/lib/commerce/direct-box-pricing";
import { resolveCustomerShippingQuote } from "@/lib/customer-shipping-pricing";
import type { CustomerShippingRateRow } from "@/lib/customer-shipping-pricing";
import { customerShippingQuoteToSekMajor } from "@/lib/customer-shipping-pricing";
import {
  producerBoxDirectTilePrices,
  resolveProducerBoxDirectDisplay,
} from "@/lib/producer-boxes/direct-display-pricing";
import { directBoxDeliveryCopy } from "@/lib/checkout/shared-pallet-close-delivery-copy";

const DIRECT_SE_149: CustomerShippingRateRow = {
  id: "direct-se",
  channel: "direct_box",
  countryCode: "SE",
  flatFeeCents: 14900,
  freeShipping: false,
  freeShippingThresholdCents: null,
  minBottles: 6,
  maxBottles: null,
  active: true,
  validFrom: null,
  validTo: null,
};

/** Catalog öre for Mas des Mesures (prod base_price_cents). */
const MAS_SLOTS = [
  { priceCents: 20858, quantity: 1 },
  { priceCents: 14000, quantity: 1 },
  { priceCents: 17380, quantity: 1 },
  { priceCents: 20858, quantity: 1 },
  { priceCents: 17380, quantity: 1 },
  { priceCents: 17380, quantity: 1 },
];

/**
 * Château del Ranq actual catalog öre (Ingrid / Stripe 5/12 & 9/12):
 * Blanc de Noir 206.84, Ranq 243.36, Vertu 208.58, Ribou 299.88,
 * Poucèt 189.45 ×2.
 */
const RANQ_SLOTS = [
  { priceCents: 20684, quantity: 1 },
  { priceCents: 24336, quantity: 1 },
  { priceCents: 20858, quantity: 1 },
  { priceCents: 29988, quantity: 1 },
  { priceCents: 18945, quantity: 2 },
];

/** Cart lines use whole-kronor catalog amounts (same as PLP→cart). */
function slotsAsCartLines(
  slots: readonly { priceCents: number; quantity: number }[],
) {
  return slots.map((slot, i) => {
    const catalogUnitSek = b2cWholeKronorFromOre(slot.priceCents);
    return {
      quantity: slot.quantity,
      cost: {
        totalAmount: { amount: String(catalogUnitSek * slot.quantity) },
      },
      merchandise: { id: `v-${i}` },
    };
  });
}

function expectedCheckoutBoxSek(
  slots: readonly { priceCents: number; quantity: number }[],
  markup: number,
): number {
  return slots.reduce((sum, slot) => {
    const catalog = b2cWholeKronorFromOre(slot.priceCents);
    return sum + directBoxUnitPriceSek(catalog, markup) * slot.quantity;
  }, 0);
}

describe("resolveProducerBoxDirectDisplay (checkout parity)", () => {
  it("matches checkout Direct: whole-kronor catalog then +markup per bottle + shipping", () => {
    const markup = getDirectBoxPriceMarkupPercent();
    const expectedBox = expectedCheckoutBoxSek(MAS_SLOTS, markup);

    const shippingQuote = resolveCustomerShippingQuote({
      channel: "direct_box",
      countryCode: "SE",
      bottleCount: 6,
      productSubtotalGrossCents: Math.round(expectedBox * 100),
      rates: [DIRECT_SE_149],
      allowLegacyFallback: false,
    });
    expect(shippingQuote.complete).toBe(true);
    expect(shippingQuote.grossCents).toBe(14900);

    const display = resolveProducerBoxDirectDisplay({
      slots: MAS_SLOTS,
      countryCode: "SE",
      rates: [DIRECT_SE_149],
      locale: "sv",
      markupPercent: markup,
    });

    expect(display).not.toBeNull();
    expect(display!.boxPriceSek).toBe(expectedBox);
    expect(display!.perBottleApproxSek).toBe(Math.round(expectedBox / 6));
    expect(display!.shippingSek).toBe(149);
    expect(display!.totalSek).toBe(expectedBox + 149);
    expect(display!.shippingComplete).toBe(true);
    expect(display!.deliveryEta).toBe(directBoxDeliveryCopy("sv"));
    expect(display!.markupPercent).toBe(markup);

    const tiles = producerBoxDirectTilePrices(MAS_SLOTS, markup);
    expect(tiles).not.toBeNull();
    expect(tiles!).toHaveLength(6);
    const tileSum = tiles!.reduce((sum, tile) => sum + tile.lineSek, 0);
    expect(tiles!.map((t) => t.unitSek)).toEqual(
      MAS_SLOTS.map((s) =>
        directBoxUnitPriceSek(b2cWholeKronorFromOre(s.priceCents), markup),
      ),
    );
    expect(tileSum).toBe(expectedBox);
    expect(tileSum).toBe(display!.boxPriceSek);
  });

  it("falls back when direct_box rate missing (Frakt beräknas i kassan.)", () => {
    const display = resolveProducerBoxDirectDisplay({
      slots: MAS_SLOTS,
      countryCode: "SE",
      rates: [],
      locale: "sv",
    });
    expect(display).not.toBeNull();
    expect(display!.shippingComplete).toBe(false);
    expect(display!.shippingSek).toBeNull();
    expect(display!.totalSek).toBeNull();
    expect(display!.boxPriceSek).toBeGreaterThan(0);
  });

  it("returns null when a slot price is missing", () => {
    const display = resolveProducerBoxDirectDisplay({
      slots: [
        ...MAS_SLOTS.slice(0, 5),
        { priceCents: null, quantity: 1 },
      ],
      countryCode: "SE",
      rates: [DIRECT_SE_149],
      locale: "en",
    });
    expect(display).toBeNull();
  });

  it("EN delivery ETA uses checkout EN copy", () => {
    const display = resolveProducerBoxDirectDisplay({
      slots: MAS_SLOTS,
      countryCode: "SE",
      rates: [DIRECT_SE_149],
      locale: "en",
    });
    expect(display!.deliveryEta).toBe(directBoxDeliveryCopy("en"));
    expect(display!.deliveryEta).toMatch(/5–10/);
  });

  it("card total == checkout Direct total for Mas and Ranq (sumDirectBoxCartMoney)", () => {
    const markup = getDirectBoxPriceMarkupPercent();
    for (const slots of [MAS_SLOTS, RANQ_SLOTS]) {
      const cartMoney = sumDirectBoxCartMoney(slotsAsCartLines(slots), markup);
      const display = resolveProducerBoxDirectDisplay({
        slots,
        countryCode: "SE",
        rates: [DIRECT_SE_149],
        locale: "sv",
        markupPercent: markup,
      });
      expect(display).not.toBeNull();
      expect(display!.boxPriceSek).toBe(cartMoney.subtotalSek);

      const shippingQuote = resolveCustomerShippingQuote({
        channel: "direct_box",
        countryCode: "SE",
        bottleCount: 6,
        productSubtotalGrossCents: Math.round(cartMoney.subtotalSek * 100),
        rates: [DIRECT_SE_149],
        allowLegacyFallback: false,
      });
      expect(shippingQuote.complete).toBe(true);
      const shippingSek = customerShippingQuoteToSekMajor(shippingQuote);
      expect(display!.shippingSek).toBe(shippingSek);
      expect(display!.totalSek).toBe(cartMoney.subtotalSek + shippingSek);
    }
  });

  it("Ranq fractional öre (189.45 / 243.36): card == checkout 1 402 (+149 = 1 551)", () => {
    const markup = getDirectBoxPriceMarkupPercent();
    // Explicit CFO binding: round öre→krona first, then ×1.05.
    expect(b2cWholeKronorFromOre(18945)).toBe(189);
    expect(b2cWholeKronorFromOre(24336)).toBe(243);
    expect(directBoxUnitPriceSek(189, markup)).toBe(198);
    expect(directBoxUnitPriceSek(243, markup)).toBe(255);

    const cartMoney = sumDirectBoxCartMoney(
      slotsAsCartLines(RANQ_SLOTS),
      markup,
    );
    expect(cartMoney.subtotalSek).toBe(1402);

    const display = resolveProducerBoxDirectDisplay({
      slots: RANQ_SLOTS,
      countryCode: "SE",
      rates: [DIRECT_SE_149],
      locale: "sv",
      markupPercent: markup,
    });
    expect(display).not.toBeNull();
    expect(display!.boxPriceSek).toBe(1402);
    expect(display!.shippingSek).toBe(149);
    expect(display!.totalSek).toBe(1551);
    expect(display!.boxPriceSek).toBe(cartMoney.subtotalSek);

    // Regression: must NOT markup on fractional kronor (189.45→199, 243.36→256).
    expect(display!.boxPriceSek).not.toBe(1405);
  });
});
