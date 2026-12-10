import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import {
  displayCurrencyForCountry,
  formatDesktopPickerTrigger,
  formatShoppingContextLabel,
  shoppingContextLanguageCode,
  shoppingPricesFootnote,
} from "@/lib/market/shopping-context-label";
import { countryPolicy } from "@/lib/market/country-registry";
import { resolveDisplayCurrencyCode } from "@/lib/shopping-context/currency-policy";

describe("shopping context picker label", () => {
  it("formats the legacy closed trigger as COUNTRY · CURRENCY · LANG", () => {
    expect(
      formatShoppingContextLabel({
        countryCode: "SE",
        currencyCode: "SEK",
        locale: "sv",
      }),
    ).toBe("SE · SEK · SV");
    expect(
      formatShoppingContextLabel({
        countryCode: "se",
        currencyCode: "sek",
        locale: "en",
      }),
    ).toBe("SE · SEK · EN");
  });

  it("maps locale to SV / EN tokens", () => {
    expect(shoppingContextLanguageCode("sv")).toBe("SV");
    expect(shoppingContextLanguageCode("en")).toBe("EN");
  });

  it("derives display currency from countryPolicy.displayCurrency (SE/US/NO)", () => {
    expect(displayCurrencyForCountry("SE")).toBe("SEK");
    expect(displayCurrencyForCountry("US")).toBe("USD");
    expect(displayCurrencyForCountry("NO")).toBe("NOK");
    expect(displayCurrencyForCountry("US")).toBe(
      countryPolicy("US").displayCurrency,
    );
    // Checkout/Stripe policy remains SEK regardless of ship-to label currency.
    expect(resolveDisplayCurrencyCode({ countryCode: "US" })).toBe("SEK");
  });

  it("builds the desktop v4 trigger with currency that follows the country policy", () => {
    expect(
      formatDesktopPickerTrigger({
        countryCode: "SE",
        currencyCode: displayCurrencyForCountry("SE"),
        locale: "sv",
      }),
    ).toBe("Sverige · SEK");
    expect(
      formatDesktopPickerTrigger({
        countryCode: "US",
        currencyCode: displayCurrencyForCountry("US"),
        locale: "en",
      }),
    ).toBe("United States · USD");
  });

  it("keeps SE picker footnotes; foreign countries use converted-from-SEK copy", () => {
    expect(shoppingPricesFootnote("sv", "SE", "panel")).toBe(
      "Priser visas i SEK för Sverige.",
    );
    expect(shoppingPricesFootnote("en", "SE", "panel")).toBe(
      "Prices are shown in SEK for Sweden.",
    );
    expect(shoppingPricesFootnote("sv", "SE", "selected")).toBe(
      "Priser visas i SEK för valt land.",
    );
    expect(shoppingPricesFootnote("en", "SE", "selected")).toBe(
      "Prices are shown in SEK for the selected country.",
    );
    expect(shoppingPricesFootnote("sv", "US", "panel")).toBe(
      "Priserna visas i USD, omräknade från SEK. Du betalar i SEK.",
    );
    expect(shoppingPricesFootnote("en", "US", "panel")).toBe(
      "Prices are shown in USD, converted from SEK. You pay in SEK.",
    );
    expect(shoppingPricesFootnote("en", "US", "selected")).toBe(
      "Prices are shown in USD, converted from SEK. You pay in SEK.",
    );
    expect(shoppingPricesFootnote("en", "NO", "panel")).toContain("NOK");
    expect(shoppingPricesFootnote("en", "US", "panel")).not.toMatch(
      /hardcoded|shown in USD for/i,
    );
  });
});

describe("shopping context picker wiring (v4 desktop)", () => {
  const pickerSrc = readFileSync(
    resolve(process.cwd(), "components/market/header-shopping-context.tsx"),
    "utf8",
  );
  const headerSrc = readFileSync(
    resolve(process.cwd(), "components/layout/header/index.tsx"),
    "utf8",
  );

  it("uses a gray mixed-case desktop trigger without pill or globe", () => {
    expect(pickerSrc).toMatch(/data-testid="shopping-context-trigger"/);
    expect(pickerSrc).toMatch(/formatDesktopPickerTrigger/);
    const pickerBlock = pickerSrc.slice(
      pickerSrc.indexOf("function ShoppingContextPicker"),
      pickerSrc.indexOf("function MobileShoppingContextRow"),
    );
    expect(pickerBlock).not.toMatch(/<Globe/);
    expect(pickerBlock).not.toMatch(/rounded-full/);
    expect(pickerBlock).toMatch(/text-muted-foreground/);
  });

  it("shows LEVERERA TILL / SPRÅK and a prices footer driven by currency policy", () => {
    expect(pickerSrc).toMatch(/t\("shopping\.deliverTo"\)/);
    expect(pickerSrc).toMatch(/t\("shopping\.language"\)/);
    expect(pickerSrc).toMatch(/data-testid="shopping-context-footer"/);
    expect(pickerSrc).toMatch(/displayCurrencyForCountry/);
    expect(pickerSrc).toMatch(/shoppingPricesFootnote/);
  });

  it("footer shopping context uses displayCurrencyForCountry like the header", () => {
    const footerBlock = pickerSrc.slice(
      pickerSrc.indexOf("export function HeaderShoppingContext"),
      pickerSrc.indexOf("export function FooterShoppingContext"),
    );
    expect(footerBlock).toMatch(
      /currency=\{displayCurrencyForCountry\(code\)\}|currency=\{currencyCode\}/,
    );
    expect(footerBlock).toMatch(/displayCurrencyForCountry\(code\)/);
    expect(footerBlock).not.toMatch(/currency=\{shopping\.currencyCode\}/);
  });

  it("ZoneTriggerLabel keeps icon/text gap-2 and joins · currency · language in one span", () => {
    const zoneBlock = pickerSrc.slice(
      pickerSrc.indexOf("function ZoneTriggerLabel"),
      pickerSrc.indexOf("function FooterZonePopover"),
    );
    expect(zoneBlock).toMatch(/<span>\s*\{label\}/);
    expect(zoneBlock).toMatch(/ · \{currency\}/);
    expect(zoneBlock).toMatch(/ · \{languageLabel\}/);
    expect(zoneBlock).not.toMatch(/<\/span>\s*\{showCurrency/);
  });

  it("country-picker footnotes use text-foreground/70 for contrast", () => {
    expect(pickerSrc).toMatch(
      /data-testid="shopping-context-footer"[\s\S]{0,120}?text-foreground\/70/,
    );
    const menuSrc = readFileSync(
      resolve(process.cwd(), "components/layout/header/mobile-menu.tsx"),
      "utf8",
    );
    expect(menuSrc).toMatch(
      /shoppingPricesFootnote[\s\S]{0,80}|text-foreground\/70[\s\S]{0,80}shoppingPricesFootnote/,
    );
    expect(menuSrc).toMatch(
      /text-foreground\/70[\s\S]{0,40}shoppingPricesFootnote|shoppingPricesFootnote[\s\S]{0,120}?/,
    );
    const footnoteLine = menuSrc
      .split("\n")
      .find((line) => line.includes("shoppingPricesFootnote"));
    expect(menuSrc).toMatch(
      /className="mb-3 text-\[12px\] text-foreground\/70"/,
    );
    expect(footnoteLine).toMatch(/shoppingPricesFootnote/);
  });

  it("wires Escape + focus return and aria-expanded on the trigger", () => {
    expect(pickerSrc).toMatch(/event\.key !== "Escape"/);
    expect(pickerSrc).toMatch(/triggerRef\.current\?\.focus\(\)/);
    expect(pickerSrc).toMatch(/aria-expanded=\{open\}/);
  });

  it("keeps the picker on desktop only (mobile uses Land och språk subpage)", () => {
    expect(headerSrc).toMatch(/hidden shrink-0 md:block[\s\S]{0,80}?HeaderShoppingContext/);
    expect(headerSrc).not.toMatch(
      /col-span-3 flex w-full basis-full[\s\S]{0,200}?HeaderShoppingContext/,
    );
  });
});
