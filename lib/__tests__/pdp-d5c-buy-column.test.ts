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
    expect(translate("sv", "cart.caseHelpSameTitle")).toBe("× 6 lika");
    expect(translate("en", "cart.caseHelpSameTitle")).toBe("× 6 same");
    expect(translate("sv", "cart.caseHelpSameBody")).toMatch(/Sex flaskor/);
    expect(translate("en", "cart.caseHelpSameBody")).toMatch(/Six bottles/);
    expect(translate("sv", "cart.caseHelpMixedTitle")).toBe("× 6 blandat");
    expect(translate("en", "cart.caseHelpMixedTitle")).toBe("× 6 mixed");
    expect(translate("sv", "cart.caseHelpMixedBody")).toMatch(/blandlåde/);
    expect(translate("en", "cart.caseHelpMixedBody")).toMatch(/mixed-case/);
    expect(translate("sv", "cart.caseHelpSingleTitle")).toMatch(/enskild flaska/);
    expect(translate("en", "cart.caseHelpSingleTitle")).toMatch(/single bottle/);
    expect(translate("sv", "cart.caseHelpSingleBody")).toMatch(/Minimiköpet/);
    expect(translate("en", "cart.caseHelpSingleBody")).toMatch(/minimum purchase/);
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
    expect(layout).toMatch(/showHelpTrigger=\{false\}/);
    expect(layout).not.toMatch(/CasePurchaseHelpTrigger/);
    expect(layout).toMatch(/showDirectDelivery=\{isDirectBoxCheckoutEnabled\(\)\}/);
    expect(layout).not.toMatch(/PdpCommerceInfoBlock/);
    expect(layout).not.toMatch(/PdpPriceLine/);
    expect(layout).not.toMatch(/PdpBoxPriceLine/);
  });

  it("orders addToCart → ingress → PdpBuyRows → seller line", () => {
    const col = readFileSync(
      resolve(process.cwd(), "components/product/pdp-buy-column.tsx"),
      "utf8",
    );
    const addIdx = col.indexOf("{addToCart}");
    const ingressIdx = col.indexOf('data-testid="pdp-ingress"');
    const rowsIdx = col.indexOf("<PdpBuyRows");
    const sellerIdx = col.indexOf('data-testid="pdp-seller-line"');
    expect(addIdx).toBeGreaterThan(-1);
    expect(ingressIdx).toBeGreaterThan(addIdx);
    expect(rowsIdx).toBeGreaterThan(ingressIdx);
    expect(sellerIdx).toBeGreaterThan(rowsIdx);
    expect(col).toMatch(
      /data-testid="pdp-ingress"[\s\S]*<PdpBuyRows[\s\S]*data-testid="pdp-seller-line"/,
    );
    expect(col).toMatch(/mt-4 text-sm font-medium text-foreground/);
    expect(col).toMatch(/className="mt-4"[\s\S]*<PdpBuyRows/);
    expect(col).toMatch(/mt-3 text-xs font-normal leading-4 text-foreground\/70/);
  });

  it("hides CasePurchaseHelpTrigger on PDP and keeps it by default elsewhere", () => {
    const selector = readFileSync(
      resolve(process.cwd(), "components/cart/case-mode-selector.tsx"),
      "utf8",
    );
    const addToCartCase = readFileSync(
      resolve(process.cwd(), "components/cart/AddToCartCase.tsx"),
      "utf8",
    );
    const conditional = readFileSync(
      resolve(process.cwd(), "components/cart/add-to-cart-conditional.tsx"),
      "utf8",
    );
    const layout = readFileSync(
      resolve(process.cwd(), "components/product/product-pdp-layout.tsx"),
      "utf8",
    );
    const shopSheet = readFileSync(
      resolve(process.cwd(), "components/cart/shop-wine-case-sheet.tsx"),
      "utf8",
    );

    expect(selector).toMatch(/showHelpTrigger = true/);
    expect(selector).toMatch(/CasePurchaseHelpTrigger/);
    expect(selector).toMatch(/w-full flex-1/);
    expect(addToCartCase).toMatch(/showHelpTrigger = true/);
    expect(addToCartCase).toMatch(/showHelpTrigger=\{showHelpTrigger\}/);
    expect(conditional).toMatch(/showHelpTrigger = true/);
    expect(layout).toMatch(/showHelpTrigger=\{false\}/);
    expect(layout).not.toMatch(/CasePurchaseHelpTrigger/);
    expect(shopSheet).toMatch(/CasePurchaseHelpTrigger/);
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

  it("open mix panel renders six-pack source line plus all three caseHelp blocks", () => {
    const rows = readFileSync(
      resolve(process.cwd(), "components/product/pdp-buy-rows.tsx"),
      "utf8",
    );
    const mixPanel = rows.slice(rows.indexOf('data-testid="pdp-mix-panel"'));
    expect(mixPanel).toMatch(/PdpSixPackSourceLine/);
    expect(mixPanel).toMatch(/cart\.caseHelpSameTitle/);
    expect(mixPanel).toMatch(/cart\.caseHelpSameBody/);
    expect(mixPanel).toMatch(/cart\.caseHelpMixedTitle/);
    expect(mixPanel).toMatch(/cart\.caseHelpMixedBody/);
    expect(mixPanel).toMatch(/cart\.caseHelpSingleTitle/);
    expect(mixPanel).toMatch(/cart\.caseHelpSingleBody/);
    expect(mixPanel).toMatch(/space-y-3/);
    expect(mixPanel).toMatch(/text-sm leading-5/);
    expect(mixPanel).toMatch(/font-medium text-foreground/);
    expect(mixPanel).toMatch(/text-foreground\/70/);
    expect(mixPanel).toMatch(/overflow-clip/);
    expect(mixPanel).not.toMatch(/font-serif/);
    expect(mixPanel).not.toMatch(/Instrument/);
    expect(mixPanel).not.toMatch(/rounded-.*border/);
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
