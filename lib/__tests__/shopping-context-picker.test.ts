import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import {
  displayCurrencyForCountry,
  formatShoppingContextLabel,
  shoppingContextLanguageCode,
} from "@/lib/market/shopping-context-label";
import { resolveDisplayCurrencyCode } from "@/lib/shopping-context/currency-policy";

describe("shopping context picker label", () => {
  it("formats the closed trigger as COUNTRY · CURRENCY · LANG", () => {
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

  it("derives display currency from the shared country policy (today always SEK)", () => {
    expect(displayCurrencyForCountry("SE")).toBe("SEK");
    expect(displayCurrencyForCountry("US")).toBe("SEK");
    expect(displayCurrencyForCountry("DE")).toBe("SEK");
    expect(displayCurrencyForCountry("SE")).toBe(
      resolveDisplayCurrencyCode({ countryCode: "SE" }),
    );
    expect(displayCurrencyForCountry("US")).toBe(
      resolveDisplayCurrencyCode({ countryCode: "US" }),
    );
  });

  it("builds the closed label with currency that follows the country policy", () => {
    for (const country of ["SE", "US", "NO", "DE"] as const) {
      const currency = displayCurrencyForCountry(country);
      expect(
        formatShoppingContextLabel({
          countryCode: country,
          currencyCode: currency,
          locale: "sv",
        }),
      ).toBe(`${country} · ${currency} · SV`);
    }
  });
});

describe("shopping context picker wiring (Del B)", () => {
  const pickerSrc = readFileSync(
    resolve(process.cwd(), "components/market/header-shopping-context.tsx"),
    "utf8",
  );
  const headerSrc = readFileSync(
    resolve(process.cwd(), "components/layout/header/index.tsx"),
    "utf8",
  );
  const menuSrc = readFileSync(
    resolve(process.cwd(), "components/layout/header/mobile-menu.tsx"),
    "utf8",
  );

  it("uses a flat uppercase trigger without pill or globe", () => {
    expect(pickerSrc).toMatch(/data-testid="shopping-context-trigger"/);
    expect(pickerSrc).toMatch(/formatShoppingContextLabel/);
    // Header picker path must not render the Globe icon in the trigger.
    const pickerBlock = pickerSrc.slice(
      pickerSrc.indexOf("function ShoppingContextPicker"),
      pickerSrc.indexOf("function ZoneTriggerLabel"),
    );
    expect(pickerBlock).not.toMatch(/<Globe/);
    expect(pickerBlock).not.toMatch(/rounded-full/);
  });

  it("shows LAND / VALUTA / SPRÅK groups and a non-choosable currency row", () => {
    expect(pickerSrc).toMatch(/t\("shopping\.country"\)/);
    expect(pickerSrc).toMatch(/t\("shopping\.currency"\)/);
    expect(pickerSrc).toMatch(/t\("shopping\.language"\)/);
    expect(pickerSrc).toMatch(/data-testid="shopping-context-currency"/);
    expect(pickerSrc).toMatch(/Currency is derived from country/);
    expect(pickerSrc).toMatch(/displayCurrencyForCountry/);
    // Del B panel has no redundant "Byt land" row (LAND already switches ship-to).
    const pickerBlock = pickerSrc.slice(
      pickerSrc.indexOf("function ShoppingContextPicker"),
      pickerSrc.indexOf("function ZoneTriggerLabel"),
    );
    expect(pickerBlock).not.toMatch(/shopping\.changeZone/);
    expect(pickerBlock).not.toMatch(/WINE_ZONE_SETTINGS_PATH/);
  });

  it("expands the drawer panel inline (not absolute) under the trigger", () => {
    expect(pickerSrc).toMatch(/placement === "drawer"/);
    expect(pickerSrc).toMatch(/relative mt-3 w-full/);
    expect(pickerSrc).not.toMatch(/bottom-full/);
    expect(pickerSrc).toMatch(/scrollIntoView/);
  });

  it("wires Escape + focus return and aria-expanded on the trigger", () => {
    expect(pickerSrc).toMatch(/event\.key !== "Escape"/);
    expect(pickerSrc).toMatch(/triggerRef\.current\?\.focus\(\)/);
    expect(pickerSrc).toMatch(/aria-expanded=\{open\}/);
  });

  it("moves the picker out of the mobile header second row into the drawer", () => {
    expect(headerSrc).not.toMatch(
      /col-span-3 flex w-full basis-full[\s\S]{0,200}?HeaderShoppingContext/,
    );
    expect(headerSrc).not.toMatch(
      /pt-2 md:hidden[\s\S]{0,120}?HeaderShoppingContext/,
    );
    // Desktop header still hosts the picker.
    expect(headerSrc).toMatch(/hidden shrink-0 md:block[\s\S]{0,80}?HeaderShoppingContext/);
    expect(menuSrc).toMatch(/data-testid="mobile-menu-shopping-context"/);
    expect(menuSrc).toMatch(/placement="drawer"/);
  });
});
