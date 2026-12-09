import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import {
  formatDesktopPickerTrigger,
  formatMobileContextRow,
  countryMenuLabel,
  displayCurrencyForCountry,
} from "@/lib/market/shopping-context-label";
import { countryPolicy } from "@/lib/market/country-registry";
import {
  STYLE_PLP_LINKS,
  PICKER_COUNTRIES_LEFT,
  PICKER_COUNTRIES_RIGHT,
  mobileRegionLinks,
  mobileGrapeLinks,
  splitTrailingParenGroup,
} from "@/lib/nav/mobile-menu-v4";
import type { MegaMenuColumn } from "@/lib/nav/shop-mega-menu";

describe("meny v4 picker labels", () => {
  it("formats the desktop trigger as Country · CURRENCY", () => {
    expect(
      formatDesktopPickerTrigger({
        countryCode: "SE",
        currencyCode: "SEK",
        locale: "sv",
      }),
    ).toBe("Sverige · SEK");
    expect(
      formatDesktopPickerTrigger({
        countryCode: "SE",
        currencyCode: displayCurrencyForCountry("SE"),
        locale: "en",
      }),
    ).toBe("Sweden · SEK");
  });

  it("formats the mobile context row with language name", () => {
    expect(
      formatMobileContextRow({
        countryCode: "SE",
        currencyCode: "SEK",
        languageLabel: "Svenska",
        locale: "sv",
      }),
    ).toBe("Sverige · SEK · Svenska");
  });

  it("strips English prose 'the ' from menu country labels", () => {
    expect(countryMenuLabel("US", "en")).toBe("United States");
    expect(countryMenuLabel("GB", "en")).toBe("United Kingdom");
    expect(countryMenuLabel("SE", "sv")).toBe("Sverige");
  });

  it("maps picker countries to countryPolicy.displayCurrency (SE→SEK, US→USD, NO→NOK)", () => {
    expect(displayCurrencyForCountry("SE")).toBe("SEK");
    expect(displayCurrencyForCountry("US")).toBe("USD");
    expect(displayCurrencyForCountry("NO")).toBe("NOK");
    for (const cc of [...PICKER_COUNTRIES_LEFT, ...PICKER_COUNTRIES_RIGHT]) {
      expect(displayCurrencyForCountry(cc)).toBe(
        countryPolicy(cc).displayCurrency,
      );
    }
  });
});

describe("meny v4 style + mega link structure", () => {
  it("exposes five Stil/Style PLP hrefs (no Rosé) for sv and en", () => {
    expect(STYLE_PLP_LINKS.sv).toHaveLength(5);
    expect(STYLE_PLP_LINKS.en).toHaveLength(5);
    expect(STYLE_PLP_LINKS.sv.map((l) => l.href)).toEqual([
      "/vin/rott-naturvin",
      "/vin/vitt-naturvin",
      "/vin/orange-naturvin",
      "/vin/mousserande-vin",
      "/vin/pet-nat",
    ]);
    expect(STYLE_PLP_LINKS.en.map((l) => l.href)).toEqual([
      "/wine/red-natural-wine",
      "/wine/white-natural-wine",
      "/wine/orange-natural-wine",
      "/wine/sparkling-wine",
      "/wine/pet-nat",
    ]);
    expect(
      STYLE_PLP_LINKS.sv.some((l) => /ros[eé]/i.test(l.href)),
    ).toBe(false);
  });

  it("keeps trailing (Sud-Ouest) as a nowrap unit without changing the string", () => {
    const label = "Sydvästra Frankrike (Sud-Ouest)";
    const parts = splitTrailingParenGroup(label);
    expect(parts).toEqual({
      lead: "Sydvästra Frankrike ",
      paren: "(Sud-Ouest)",
    });
    expect(`${parts!.lead}${parts!.paren}`).toBe(label);
    expect(splitTrailingParenGroup("Languedoc")).toBeNull();
  });

  it("reuses mega region/grape hrefs for mobile subpages", () => {
    const columns: MegaMenuColumn[] = [
      {
        id: "region",
        heading: "Region",
        links: [{ href: "/vin/naturvin-loire", label: "Loire" }],
      },
      {
        id: "grape",
        heading: "Druva",
        links: [{ href: "/vin/syrah", label: "Syrah" }],
      },
      { id: "colour", heading: "Stil", links: [] },
      { id: "producers", heading: "Producenter", links: [] },
    ];
    expect(mobileRegionLinks(columns)[0]?.href).toBe("/vin/naturvin-loire");
    expect(mobileGrapeLinks(columns)[0]?.href).toBe("/vin/syrah");
  });
});

describe("meny v4 wiring (source)", () => {
  const headerSrc = readFileSync(
    resolve(process.cwd(), "components/layout/header/index.tsx"),
    "utf8",
  );
  const menuSrc = readFileSync(
    resolve(process.cwd(), "components/layout/header/mobile-menu.tsx"),
    "utf8",
  );
  const pickerSrc = readFileSync(
    resolve(process.cwd(), "components/market/header-shopping-context.tsx"),
    "utf8",
  );
  const sv = JSON.parse(
    readFileSync(resolve(process.cwd(), "messages/sv.json"), "utf8"),
  );
  const en = JSON.parse(
    readFileSync(resolve(process.cwd(), "messages/en.json"), "utf8"),
  );

  it("removes HEM from the PACT desktop nav and keeps logo as plain <a>", () => {
    expect(headerSrc).toMatch(/PACT v4: no HEM/);
    expect(headerSrc).toMatch(/<a\s*\n?\s*href=\{paths\.home\}/);
    expect(headerSrc).toMatch(/aria-label=\{t\("nav\.logoHome"\)\}/);
    expect(sv.nav.logoHome).toBe("PACT Wines startsida");
    expect(en.nav.logoHome).toBe("PACT Wines home");
    expect(sv.nav.style).toBe("STIL");
    expect(en.nav.style).toBe("STYLE");
  });

  it("locks mega colour heading to Färg och stil / Colour and style (CSS uppercases)", () => {
    const megaSrc = readFileSync(
      resolve(process.cwd(), "lib/nav/shop-mega-menu.ts"),
      "utf8",
    );
    expect(megaSrc).toMatch(/colour:\s*"Färg och stil"/);
    expect(megaSrc).toMatch(/colour:\s*"Colour and style"/);
  });

  it("keeps Stil + producer anchors in SSR (sr-only) when the drawer is closed", () => {
    expect(menuSrc).toMatch(/data-testid="mobile-menu-ssr-links"/);
    expect(menuSrc).toMatch(/stylePlpLinks/);
    expect(menuSrc).toMatch(/shopCollection\(p\.handle\)/);
    expect(menuSrc).toMatch(/className="sr-only"/);
  });

  it("builds the desktop panel with LEVERERA TILL, SPRÅK, footer copy, and checkmarks", () => {
    expect(pickerSrc).toMatch(/formatDesktopPickerTrigger/);
    expect(pickerSrc).toMatch(/w-\[460px\]/);
    expect(pickerSrc).toMatch(/shopping\.deliverTo/);
    expect(pickerSrc).toMatch(/shoppingPricesFootnote/);
    expect(pickerSrc).toMatch(/data-testid="shopping-context-footer"/);
    expect(pickerSrc).toMatch(/✓/);
    expect(pickerSrc).toMatch(/fixed z-50 w-\[460px\]/);
    expect(pickerSrc).toMatch(/header\.getBoundingClientRect\(\)\.bottom/);
    expect(pickerSrc).toMatch(/ChevronDown/);
  });

  it("locks PACT header height to --top-spacing (content offset match)", () => {
    expect(headerSrc).toMatch(/h-\[var\(--top-spacing\)\]/);
    expect(headerSrc).toMatch(/box-border/);
  });

  it("wires mobile L1 rows (→ vs ›) and Land och språk subpage", () => {
    expect(menuSrc).toMatch(/nav\.style/);
    expect(menuSrc).toMatch(/nav\.producers/);
    expect(menuSrc).toMatch(/shopping\.landAndLanguage/);
    expect(menuSrc).toMatch(/shoppingPricesFootnote/);
    expect(menuSrc).toMatch(/MobileShoppingContextRow/);
    expect(menuSrc).toMatch(/>\s*→\s*</);
    expect(menuSrc).toMatch(/>\s*›\s*</);
    // MER rows (boxes/guides/about/profile) must not use →
    const merBlock = menuSrc.slice(
      menuSrc.indexOf('t("nav.more")'),
      menuSrc.indexOf("MobileShoppingContextRow"),
    );
    expect(merBlock).not.toMatch(/→/);
    // Subpage list rows: border-b under 3px title rule (no extra border-t gap)
    expect(menuSrc).toMatch(/border-t-0 border-b/);
    // SPRÅK is a 2-col grid like countries
    expect(menuSrc).toMatch(/grid grid-cols-2 border-l border-r border-t/);
  });
});
