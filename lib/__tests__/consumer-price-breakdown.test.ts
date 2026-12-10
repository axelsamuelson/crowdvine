import { describe, expect, it, vi } from "vitest";
import { calculatePriceBreakdown } from "@/lib/price-breakdown";
import { directBoxUnitPriceSek } from "@/lib/commerce/direct-box-pricing";
import { buildConsumerPriceBreakdownDisplay } from "@/lib/pdp/consumer-price-breakdown";
import { formatSekAsDisplayMoney } from "@/lib/shopping-context/format";
import { roundAmountForDisplay } from "@/lib/shopping-context/format";

/** Ingrid example: Up Tempo @ 172 with import cost → 90 / 23 / 35 / handling 24. */
const UP_TEMPO = {
  cost_amount: 8,
  exchange_rate: 11.13,
  alcohol_tax_cents: 2219,
  margin_percentage: 20,
  base_price_cents: 17200,
};

/** Chinon-style @ 182 → handling 13 (ceil rows sum to 169). */
const CHINON = {
  cost_amount: 9.05,
  exchange_rate: 12,
  alcohol_tax_cents: 2219,
  margin_percentage: 20,
  base_price_cents: 18200,
};

function displayFromWine(
  wine: typeof UP_TEMPO,
  displayedPriceSek?: number,
  warn?: (message: string, meta?: Record<string, unknown>) => void,
) {
  const bd = calculatePriceBreakdown(wine);
  return buildConsumerPriceBreakdownDisplay({
    costSek: bd.cost,
    alcoholTaxSek: bd.alcoholTax,
    vatSek: bd.vat,
    displayedPriceSek: displayedPriceSek ?? bd.listTotalInclVat ?? bd.total,
    round: "ceil",
    warn,
  });
}

describe("buildConsumerPriceBreakdownDisplay", () => {
  it("Up Tempo 172 → handling 24 (90 + 23 + 35)", () => {
    const d = displayFromWine(UP_TEMPO);
    expect(d.displayedPriceSek).toBe(172);
    expect(d.hidNegativeRemainder).toBe(false);
    expect(d.rows.map((r) => [r.lineKey, r.amountSek])).toEqual([
      ["bottleCost", 90],
      ["alcoholTax", 23],
      ["vat", 35],
      ["handling", 24],
    ]);
    expect(d.sumSek).toBe(172);
    expect(d.rows.reduce((s, r) => s + r.percent, 0)).toBe(100);
  });

  it("Chinon 182 → handling 13", () => {
    const d = displayFromWine(CHINON);
    expect(d.displayedPriceSek).toBe(182);
    const handling = d.rows.find((r) => r.lineKey === "handling");
    expect(handling?.amountSek).toBe(13);
    expect(d.sumSek).toBe(182);
    expect(d.rows.reduce((s, r) => s + r.percent, 0)).toBe(100);
  });

  it("uses the on-screen direct-delivery price (+5%) when that is displayed", () => {
    const bd = calculatePriceBreakdown(UP_TEMPO);
    const direct = directBoxUnitPriceSek(bd.listTotalInclVat ?? bd.total);
    expect(direct).toBe(Math.round(172 * 1.05)); // 181
    const d = buildConsumerPriceBreakdownDisplay({
      costSek: bd.cost,
      alcoholTaxSek: bd.alcoholTax,
      vatSek: bd.vat,
      displayedPriceSek: direct,
      round: "ceil",
    });
    expect(d.displayedPriceSek).toBe(181);
    const handling = d.rows.find((r) => r.lineKey === "handling");
    // 181 − 90 − 23 − 35 = 33
    expect(handling?.amountSek).toBe(33);
    expect(d.sumSek).toBe(181);
  });

  it("SV and EN format the same whole-kronor figures (SEK-first rounding)", () => {
    const d = displayFromWine(UP_TEMPO);
    const costSek = d.rows.find((r) => r.lineKey === "bottleCost")!.amountSek;
    expect(costSek).toBe(90);
    const rounded = roundAmountForDisplay(costSek, "SEK", "ceil");
    const sv = formatSekAsDisplayMoney(
      rounded,
      { currencyCode: "SEK", locale: "sv", sekToDisplayRate: 1 },
      { round: "round" },
    );
    const en = formatSekAsDisplayMoney(
      rounded,
      { currencyCode: "SEK", locale: "en", sekToDisplayRate: 1 },
      { round: "round" },
    );
    expect(sv.replace(/\u00a0/g, " ")).toMatch(/^90\s*kr$/);
    expect(en.replace(/\u00a0/g, " ")).toMatch(/^90\s*SEK$/);
    // Same integer even if a non-1 rate were present before rounding (legacy bug path).
    const fractional = 88.78;
    const sekFirstSv = roundAmountForDisplay(fractional, "SEK", "ceil");
    const sekFirstEn = roundAmountForDisplay(fractional, "SEK", "ceil");
    expect(sekFirstSv).toBe(sekFirstEn);
    expect(sekFirstSv).toBe(89);
  });

  it("hides handling and warns when remainder would be negative", () => {
    const warn = vi.fn();
    const d = buildConsumerPriceBreakdownDisplay({
      costSek: 100,
      alcoholTaxSek: 50,
      vatSek: 40,
      displayedPriceSek: 172, // 100+50+40 ceil = 190 > 172
      round: "ceil",
      warn,
    });
    expect(d.hidNegativeRemainder).toBe(true);
    expect(d.rows.some((r) => r.lineKey === "handling")).toBe(false);
    expect(warn).toHaveBeenCalledOnce();
  });
});
