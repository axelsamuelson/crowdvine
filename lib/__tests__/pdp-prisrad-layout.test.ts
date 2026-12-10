import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

describe("PDP prisrad layout source assertions", () => {
  it("WinePdpHeroBox keeps price right-aligned and belowPrice full-width left", () => {
    const src = readFileSync(
      resolve(process.cwd(), "components/product/wine-pdp-hero-box.tsx"),
      "utf8",
    );
    expect(src).toMatch(/md:justify-self-end/);
    expect(src).toMatch(/md:items-end/);
    expect(src).toMatch(/belowPrice[\s\S]*md:col-span-2/);
    expect(src).not.toMatch(/belowPrice[\s\S]*md:text-right/);
  });

  it("PdpPriceLine accepts children, nowrap at lg, and aria from control text", () => {
    const src = readFileSync(
      resolve(process.cwd(), "components/product/pdp-price-line.tsx"),
      "utf8",
    );
    expect(src).toMatch(/children\?:/);
    expect(src).toMatch(/\{children\}/);
    expect(src).toMatch(/lg:whitespace-nowrap/);
    expect(src).toMatch(/priceLineControl[\s\S]*replace\(\/\[▸▾\]/);
    expect(src).toMatch(/after:h-11/);
  });

  it("exposes fpack chip copy keys in sv/en messages", () => {
    const sv = JSON.parse(
      readFileSync(resolve(process.cwd(), "messages/sv.json"), "utf8"),
    );
    const en = JSON.parse(
      readFileSync(resolve(process.cwd(), "messages/en.json"), "utf8"),
    );
    expect(sv.shop.fpackMixHint).toBe(
      "Vinerna här kan blandas i samma låda om sex flaskor.",
    );
    expect(en.shop.fpackMixHint).toBe(
      "These wines can be mixed in the same box of six.",
    );
    expect(sv.shop.fpackClearAria).toMatch(/\{label\}/);
    expect(en.shop.fpackClearAria).toMatch(/\{label\}/);
  });

  it("PriceBreakdown uses monochrome styles for balanceToDisplayedPrice", () => {
    const src = readFileSync(
      resolve(process.cwd(), "components/product/price-breakdown.tsx"),
      "utf8",
    );
    expect(src).toMatch(/MONOCHROME_SEGMENT_STYLES/);
    expect(src).toMatch(/monochrome:\s*balanceToDisplayedPrice/);
    expect(src).toMatch(/bg-foreground/);
    expect(src).toMatch(/muted-foreground/);
  });
});
