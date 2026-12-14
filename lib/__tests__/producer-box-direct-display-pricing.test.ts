import { describe, expect, it } from "vitest";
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

/** Catalog öre for a realistic 6-bottle box (shared-pallet list prices). */
const MAS_SLOTS = [
  { priceCents: 17200, quantity: 1 },
  { priceCents: 17700, quantity: 1 },
  { priceCents: 17900, quantity: 1 },
  { priceCents: 18500, quantity: 1 },
  { priceCents: 18900, quantity: 1 },
  { priceCents: 17700, quantity: 1 },
];

/** Second box fixture (Château del Ranq-like catalog cents). */
const RANQ_SLOTS = [
  { priceCents: 20900, quantity: 1 },
  { priceCents: 22900, quantity: 1 },
  { priceCents: 21900, quantity: 1 },
  { priceCents: 24900, quantity: 1 },
  { priceCents: 25900, quantity: 1 },
  { priceCents: 23900, quantity: 1 },
];

function slotsAsCartLines(
  slots: readonly { priceCents: number; quantity: number }[],
) {
  return slots.map((slot, i) => {
    const catalogUnitSek = slot.priceCents / 100;
    return {
      quantity: slot.quantity,
      cost: {
        totalAmount: { amount: String(catalogUnitSek * slot.quantity) },
      },
      merchandise: { id: `v-${i}` },
    };
  });
}

describe("resolveProducerBoxDirectDisplay (checkout parity)", () => {
  it("matches checkout Direct: +markup per bottle + resolveCustomerShippingQuote direct_box", () => {
    const markup = getDirectBoxPriceMarkupPercent();
    const expectedBox = MAS_SLOTS.reduce((sum, slot) => {
      const unit = directBoxUnitPriceSek(slot.priceCents / 100, markup);
      return sum + unit * slot.quantity;
    }, 0);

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
    // No hardcoded 5% literal in the resolved path — markup comes from helper.
    expect(display!.markupPercent).toBe(markup);

    // Tile line prices (same directBoxUnitPriceSek) sum to card == checkout box.
    const tiles = producerBoxDirectTilePrices(MAS_SLOTS, markup);
    expect(tiles).not.toBeNull();
    expect(tiles!).toHaveLength(6);
    const tileSum = tiles!.reduce((sum, tile) => sum + tile.lineSek, 0);
    expect(tiles!.map((t) => t.unitSek)).toEqual(
      MAS_SLOTS.map((s) =>
        directBoxUnitPriceSek(s.priceCents / 100, markup),
      ),
    );
    expect(tileSum).toBe(expectedBox);
    expect(tileSum).toBe(display!.boxPriceSek);
    expect(display!.tilePrices.map((t) => t.lineSek)).toEqual(
      tiles!.map((t) => t.lineSek),
    );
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
});
