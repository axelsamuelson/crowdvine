import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  formatSixBottleBoxAmount,
  sixBottleBoxPriceSek,
  sixBottleBoxPriceSekFromProduct,
} from "@/lib/pdp/box-price";
import { translate } from "@/lib/i18n/messages";

describe("sixBottleBoxPriceSek", () => {
  it("multiplies whole-kronor bottle price by 6", () => {
    expect(sixBottleBoxPriceSek(496)).toBe(2976);
    expect(sixBottleBoxPriceSek(280)).toBe(1680);
  });

  it("rounds bottle price before multiply (half-up whole kronor)", () => {
    expect(sixBottleBoxPriceSek(495.4)).toBe(2970);
    expect(sixBottleBoxPriceSek(495.5)).toBe(2976);
  });

  it("returns null for missing / non-positive prices", () => {
    expect(sixBottleBoxPriceSek(null)).toBeNull();
    expect(sixBottleBoxPriceSek(undefined)).toBeNull();
    expect(sixBottleBoxPriceSek(0)).toBeNull();
    expect(sixBottleBoxPriceSek(-10)).toBeNull();
  });

  it("uses getProductListPriceSek binding from öre", () => {
    expect(
      sixBottleBoxPriceSekFromProduct({
        priceBreakdown: { basePriceCents: 49600 },
      }),
    ).toBe(2976);
    // 29326 öre → 293 kr (half-up), ×6 = 1758
    expect(
      sixBottleBoxPriceSekFromProduct({
        priceBreakdown: { basePriceCents: 29326 },
      }),
    ).toBe(1758);
  });
});

describe("formatSixBottleBoxAmount", () => {
  it("uses nbsp thousands separator in SV so the amount never wraps", () => {
    const s = formatSixBottleBoxAmount(2976, "sv");
    expect(s).toBe("2\u00a0976\u00a0kr");
    expect(s.includes(" ")).toBe(false);
  });

  it("formats EN as SEK + nbsp + comma thousands", () => {
    const s = formatSixBottleBoxAmount(2976, "en");
    expect(s).toBe("SEK\u00a02,976");
    expect(s.startsWith("SEK\u00a0")).toBe(true);
  });

  it("formats amounts under 1000 without thousands sep", () => {
    expect(formatSixBottleBoxAmount(996, "sv")).toBe("996\u00a0kr");
    expect(formatSixBottleBoxAmount(996, "en")).toBe("SEK\u00a0996");
  });
});

describe("PDP box line + fallback B copy", () => {
  it("keeps the whole box price line on one row (whitespace-nowrap)", () => {
    const src = readFileSync(
      resolve(process.cwd(), "components/product/pdp-box-price-line.tsx"),
      "utf8",
    );
    expect(src).toMatch(/whitespace-nowrap/);
  });

  it("EN fallback B says mix different wines (not freely)", () => {
    const en = translate("en", "commerce.minSixSameSender");
    expect(en).toContain("mix different wines in the box");
    expect(en.toLowerCase()).not.toContain("freely");
  });
});
