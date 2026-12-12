import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { translate } from "@/lib/i18n/messages";

describe("D5c buy column copy", () => {
  it("exposes SV/EN row labels and price condition", () => {
    expect(translate("sv", "product.pdp.rowDelivery")).toBe("Leverans");
    expect(translate("en", "product.pdp.rowDelivery")).toBe("Delivery");
    expect(translate("sv", "product.pdp.rowMixWines")).toBe("Blanda viner");
    expect(translate("en", "product.pdp.rowMixWines")).toBe("Mix wines");
    expect(translate("sv", "product.pdp.priceConditionSharedPallet")).toBe(
      "Pris vid delad pall",
    );
    expect(translate("en", "product.pdp.priceConditionSharedPallet")).toBe(
      "Price with shared pallet",
    );
    expect(translate("sv", "product.pdp.pricePerBottleUnit")).toBe("/flaska");
    expect(translate("en", "product.pdp.pricePerBottleUnit")).toBe("/bottle");
    expect(translate("sv", "product.pdp.rowBoxOfSix", { amount: "936 kr" })).toBe(
      "Låda om 6 · 936 kr",
    );
    expect(
      translate("en", "product.pdp.rowBoxOfSix", { amount: "SEK 936" }),
    ).toBe("Box of 6 · SEK 936");
  });

  it("keeps UPS age check wording unchanged vs prior Camille copy", () => {
    expect(translate("sv", "product.pdp.deliveryDirectP6")).toBe(
      "UPS kontrollerar vid överlämningen att du har fyllt\u00a020\u00a0år.",
    );
    expect(translate("en", "product.pdp.deliveryDirectP6")).toBe(
      "UPS checks at handover that you are\u00a020\u00a0or older.",
    );
    expect(translate("sv", "product.pdp.priceBreakdownDirectBody")).toContain(
      translate("sv", "product.pdp.deliveryDirectP6"),
    );
  });
});

describe("D5c PDP layout wiring", () => {
  it("uses PdpBuyColumn for wine with segments-first case controls", () => {
    const layout = readFileSync(
      resolve(process.cwd(), "components/product/product-pdp-layout.tsx"),
      "utf8",
    );
    expect(layout).toMatch(/PdpBuyColumn/);
    expect(layout).toMatch(/segmentsFirst/);
    expect(layout).toMatch(/CasePurchaseHelpTrigger/);
    expect(layout).toMatch(/showDirectDelivery=\{isDirectBoxCheckoutEnabled\(\)\}/);
    expect(layout).not.toMatch(/PdpCommerceInfoBlock/);
    expect(layout).not.toMatch(/PdpPriceLine/);
    expect(layout).not.toMatch(/PdpBoxPriceLine/);
  });

  it("accordion keeps price breakdown + six-pack + delivery panel", () => {
    const rows = readFileSync(
      resolve(process.cwd(), "components/product/pdp-buy-rows.tsx"),
      "utf8",
    );
    expect(rows).toMatch(/balanceToDisplayedPrice/);
    expect(rows).toMatch(/PdpSixPackSourceLine/);
    expect(rows).toMatch(/whitespace-nowrap/);
    expect(rows).toMatch(/2–3&nbsp;veckor/);
    expect(rows).toMatch(/2–3&nbsp;weeks/);
    expect(rows).toMatch(/rowDelivery/);
    // Row 2 label is always Leverans/Delivery — no "från 99".
    expect(rows).not.toMatch(/från 99/);
    expect(rows).not.toMatch(/from SEK 99/);
    // pdp_section_opened for all three rows — stable row ids (not localized labels)
    expect(rows).toMatch(/pdp_section_opened/);
    expect(rows).toMatch(/price_breakdown/);
    expect(rows).toMatch(/"box_of_6"/);
    expect(rows).toMatch(/"delivery"/);
    expect(rows).toMatch(/"mix"/);
    expect(rows).not.toMatch(/"Låda om 6"/);
    expect(rows).not.toMatch(/"Blanda viner"/);
  });

  it("price condition sits under price in independent right column (§3.2)", () => {
    const col = readFileSync(
      resolve(process.cwd(), "components/product/pdp-buy-column.tsx"),
      "utf8",
    );
    expect(col).toMatch(/data-testid="pdp-bottle-price-row"/);
    expect(col).toMatch(/data-testid="pdp-price-condition"/);
    expect(col).toMatch(/mt-1 text-right text-xs/);
    expect(col).toMatch(/priceConditionSharedPallet/);
    expect(col).toMatch(/data-testid="pdp-ingress"/);
    // Seller line: no text-balance (EN wraps before nowrap "of withdrawal", §5)
    expect(col).not.toMatch(/pdp-seller-line[\s\S]{0,80}text-balance/);
    expect(col).toMatch(/of&nbsp;withdrawal/);
    expect(col).toMatch(/dagars&nbsp;ångerrätt/);
    // Condition must not be a grid cell on the producer row
    expect(col).not.toMatch(/col-start-2[\s\S]*pdp-price-condition/);
    // Analytics: price_viewed + former prisrad/pallet/six-pack view events
    expect(col).toMatch(/PriceViewTracker/);
    expect(col).toMatch(/source="product"/);
    expect(col).toMatch(/pdp_price_line_viewed/);
    expect(col).toMatch(/trackPalletStatusViewed/);
    expect(col).toMatch(/six_pack_rule_viewed/);
    expect(col).toMatch(/VisibleOnceTracker/);
  });
});
