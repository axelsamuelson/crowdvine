import { describe, expect, it } from "vitest";
import { translate } from "@/lib/i18n/messages";
import {
  computePriceBreakdownExampleFigures,
  priceBreakdownExampleParams,
} from "@/lib/pdp/price-breakdown-example";

describe("computePriceBreakdownExampleFigures", () => {
  it("Up Tempo 172 → shared 6×172+99, direct 6×181+149", () => {
    const f = computePriceBreakdownExampleFigures(172);
    expect(f).toEqual({
      bottleSek: 172,
      directBottleSek: 181, // round(172 * 1.05)
      sharedTotalSek: 6 * 172 + 99, // 1131
      directTotalSek: 6 * 181 + 149, // 1235
      sharedShippingSek: 99,
      directShippingSek: 149,
      packBottles: 6,
    });
  });

  it("legacy Camille 496 → shared 3075 / direct 3275", () => {
    const f = computePriceBreakdownExampleFigures(496);
    expect(f?.directBottleSek).toBe(521);
    expect(f?.sharedTotalSek).toBe(3075);
    expect(f?.directTotalSek).toBe(3275);
  });
});

describe("priceBreakdownExampleParams + messages", () => {
  it("SV and EN interpolate Up Tempo figures", () => {
    const sv = priceBreakdownExampleParams(172, "sv")!;
    const en = priceBreakdownExampleParams(172, "en")!;
    const svText = translate("sv", "product.pdp.priceBreakdownExample", sv);
    const enText = translate("en", "product.pdp.priceBreakdownExample", en);
    expect(svText).toContain("172");
    expect(svText).toContain("1\u00a0131"); // nbsp thousands
    expect(svText).toContain("181");
    expect(svText).not.toContain("496");
    expect(enText).toContain("SEK 172");
    expect(enText).toContain("1,131");
    expect(enText).toContain("SEK 181");
    expect(enText).not.toContain("496");
  });
});
