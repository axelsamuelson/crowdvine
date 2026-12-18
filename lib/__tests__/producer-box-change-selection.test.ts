import { describe, expect, it } from "vitest";
import { b2cWholeKronorFromOre } from "@/lib/cart/b2c-line-pricing";
import { sumDirectBoxCartMoney } from "@/lib/commerce/direct-box-cart-subtotal";
import {
  directBoxUnitPriceSek,
  getDirectBoxPriceMarkupPercent,
} from "@/lib/commerce/direct-box-pricing";
import {
  changeSelectionBlocksPlus,
  changeSelectionIsComplete,
  changeSelectionRemaining,
  mergePrefillQuantities,
  mixedCaseSheetCtaCopy,
  mixedCaseSheetCtaEnabled,
  mixedCaseSheetShowsPriceLine,
  partitionWinesForChangeSelection,
  preferredWineIdsFromSlots,
  quantitiesFromBoxSlots,
  sumChangeSelectionBoxPriceSek,
} from "@/lib/producer-boxes/change-selection";
import { DEFAULT_PRODUCER_BOXES } from "@/lib/producer-boxes/config";

/** Catalog öre for Mas des Mesures (same as card/checkout parity tests). */
const MAS_SLOTS = [
  { wineId: "fractale", priceCents: 20858, quantity: 1 },
  { wineId: "gemme", priceCents: 14000, quantity: 1 },
  { wineId: "kairos", priceCents: 17380, quantity: 1 },
  { wineId: "premices", priceCents: 20858, quantity: 1 },
  { wineId: "claparedes", priceCents: 17380, quantity: 1 },
  { wineId: "septentrion", priceCents: 17380, quantity: 1 },
] as const;

const EXTRA_WINES = [
  { wineId: "barycentre", priceCents: 17380 },
  { wineId: "symbiose", priceCents: 13048 },
] as const;

function expectedCheckoutBoxSek(
  slots: readonly { priceCents: number; quantity: number }[],
  markup: number,
): number {
  return slots.reduce((sum, slot) => {
    const catalog = b2cWholeKronorFromOre(slot.priceCents);
    return sum + directBoxUnitPriceSek(catalog, markup) * slot.quantity;
  }, 0);
}

function slotsAsCartLines(
  slots: readonly { wineId: string; priceCents: number; quantity: number }[],
) {
  return slots.map((slot) => {
    const catalogUnitSek = b2cWholeKronorFromOre(slot.priceCents);
    return {
      quantity: slot.quantity,
      cost: {
        totalAmount: { amount: String(catalogUnitSek * slot.quantity) },
      },
      merchandise: { id: slot.wineId },
    };
  });
}

describe("producer-box change selection", () => {
  const markup = getDirectBoxPriceMarkupPercent();

  it("Mas des Mesures original box sum matches sumDirectBoxCartMoney / checkout", () => {
    const expected = expectedCheckoutBoxSek(MAS_SLOTS, markup);
    expect(expected).toBe(1134);

    const cartMoney = sumDirectBoxCartMoney(
      slotsAsCartLines([...MAS_SLOTS]),
      markup,
    );
    expect(cartMoney.subtotalSek).toBe(1134);

    const wines = MAS_SLOTS.map((s) => ({
      id: s.wineId,
      base_price_cents: s.priceCents,
    }));
    const quantities = quantitiesFromBoxSlots(MAS_SLOTS);
    expect(sumChangeSelectionBoxPriceSek(wines, quantities, markup)).toBe(1134);
    expect(sumChangeSelectionBoxPriceSek(wines, quantities, markup)).toBe(
      cartMoney.subtotalSek,
    );
  });

  it("Septentrion −1 / Fractale +1 sum is 1170 and matches cart money", () => {
    const swapped = [
      { wineId: "fractale", priceCents: 20858, quantity: 2 },
      { wineId: "gemme", priceCents: 14000, quantity: 1 },
      { wineId: "kairos", priceCents: 17380, quantity: 1 },
      { wineId: "premices", priceCents: 20858, quantity: 1 },
      { wineId: "claparedes", priceCents: 17380, quantity: 1 },
    ] as const;
    const expected = expectedCheckoutBoxSek(swapped, markup);
    expect(expected).toBe(1170);

    const cartMoney = sumDirectBoxCartMoney(
      slotsAsCartLines([...swapped]),
      markup,
    );
    expect(cartMoney.subtotalSek).toBe(1170);

    const wines = [
      ...MAS_SLOTS.map((s) => ({
        id: s.wineId,
        base_price_cents: s.priceCents,
      })),
      ...EXTRA_WINES.map((s) => ({
        id: s.wineId,
        base_price_cents: s.priceCents,
      })),
    ];
    const quantities = {
      fractale: 2,
      gemme: 1,
      kairos: 1,
      premices: 1,
      claparedes: 1,
      septentrion: 0,
      barycentre: 0,
      symbiose: 0,
    };
    expect(sumChangeSelectionBoxPriceSek(wines, quantities, markup)).toBe(1170);
    expect(sumChangeSelectionBoxPriceSek(wines, quantities, markup)).toBe(
      cartMoney.subtotalSek,
    );
  });

  it("prefills box quantities after a zeroed load map", () => {
    const wineIds = [
      ...MAS_SLOTS.map((s) => s.wineId),
      ...EXTRA_WINES.map((s) => s.wineId),
    ];
    const prefill = quantitiesFromBoxSlots(MAS_SLOTS);
    const merged = mergePrefillQuantities(wineIds, prefill);
    expect(merged).toEqual({
      fractale: 1,
      gemme: 1,
      kairos: 1,
      premices: 1,
      claparedes: 1,
      septentrion: 1,
      barycentre: 0,
      symbiose: 0,
    });
    expect(Object.values(merged).reduce((a, b) => a + b, 0)).toBe(6);
  });

  it("blocks + at 6 and reports remaining bottles", () => {
    expect(changeSelectionBlocksPlus(6)).toBe(true);
    expect(changeSelectionBlocksPlus(5)).toBe(false);
    expect(changeSelectionIsComplete(6)).toBe(true);
    expect(changeSelectionIsComplete(5)).toBe(false);
    expect(changeSelectionRemaining(4)).toBe(2);
    expect(changeSelectionRemaining(6)).toBe(0);
  });

  it("PDP blandlåda: Direct sum at 6 matches cart money; CTA disabled under 6", () => {
    const wines = MAS_SLOTS.map((s) => ({
      id: s.wineId,
      base_price_cents: s.priceCents,
    }));
    const quantities = quantitiesFromBoxSlots(MAS_SLOTS);
    const sheetSum = sumChangeSelectionBoxPriceSek(wines, quantities, markup);
    const cartSum = sumDirectBoxCartMoney(
      slotsAsCartLines([...MAS_SLOTS]),
      markup,
    ).subtotalSek;
    expect(sheetSum).toBe(cartSum);
    expect(sheetSum).toBe(1134);

    expect(mixedCaseSheetCtaEnabled(0)).toBe(false);
    expect(mixedCaseSheetCtaEnabled(5)).toBe(false);
    expect(mixedCaseSheetCtaEnabled(6)).toBe(true);

    // Partial selection still uses Direct unit math (not catalog).
    const partial = { fractale: 2, gemme: 0, kairos: 0, premices: 0, claparedes: 0, septentrion: 0 };
    expect(sumChangeSelectionBoxPriceSek(wines, partial, markup)).toBe(
      directBoxUnitPriceSek(b2cWholeKronorFromOre(20858), markup) * 2,
    );
    expect(mixedCaseSheetCtaEnabled(2)).toBe(false);
  });

  it("shared sheet CTA copy: 0 → select six, 4 → 2 more, 6 → add with price", () => {
    expect(mixedCaseSheetCtaCopy(0)).toEqual({ kind: "select_six" });
    expect(mixedCaseSheetCtaCopy(4)).toEqual({ kind: "select_more", n: 2 });
    expect(mixedCaseSheetCtaCopy(6)).toEqual({ kind: "add_with_price" });
    expect(mixedCaseSheetCtaEnabled(0)).toBe(false);
    expect(mixedCaseSheetCtaEnabled(4)).toBe(false);
    expect(mixedCaseSheetCtaEnabled(6)).toBe(true);
  });

  it("header price line only at 6/6 (no select-six under-header line when incomplete)", () => {
    expect(mixedCaseSheetShowsPriceLine(0)).toBe(false);
    expect(mixedCaseSheetShowsPriceLine(4)).toBe(false);
    expect(mixedCaseSheetShowsPriceLine(5)).toBe(false);
    expect(mixedCaseSheetShowsPriceLine(6)).toBe(true);
  });

  it("orders box wines first, then more-from extras", () => {
    const preferred = preferredWineIdsFromSlots(MAS_SLOTS);
    expect(preferred).toEqual([
      "fractale",
      "gemme",
      "kairos",
      "premices",
      "claparedes",
      "septentrion",
    ]);

    const apiOrder = [
      { id: "symbiose" },
      { id: "fractale" },
      { id: "barycentre" },
      { id: "septentrion" },
      { id: "gemme" },
      { id: "kairos" },
      { id: "premices" },
      { id: "claparedes" },
    ];
    const { boxWines, moreWines } = partitionWinesForChangeSelection(
      apiOrder,
      preferred,
    );
    expect(boxWines.map((w) => w.id)).toEqual(preferred);
    expect(moreWines.map((w) => w.id)).toEqual(["symbiose", "barycentre"]);
  });

  it("Mas des Mesures config lines stay six unique wines for change-selection order", () => {
    const mas = DEFAULT_PRODUCER_BOXES.find((b) => b.id === "mas-des-mesures");
    expect(mas).toBeTruthy();
    const ids = preferredWineIdsFromSlots(mas!.lines);
    expect(ids).toHaveLength(6);
    expect(new Set(ids).size).toBe(6);
  });
});
