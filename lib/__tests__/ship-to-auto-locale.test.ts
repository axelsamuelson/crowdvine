import { describe, expect, it } from "vitest";

import { localeForShipToCountry } from "@/lib/i18n/locale-for-ship-to";
import { navigationAfterShipToCountryChange } from "@/lib/market/ship-to-locale-navigation";
import { isUiLocalizationEnabled } from "@/lib/localization";

describe("localeForShipToCountry", () => {
  it("maps Sweden to Swedish and every other country to English", () => {
    expect(localeForShipToCountry("SE")).toBe("sv");
    expect(localeForShipToCountry("se")).toBe("sv");
    expect(localeForShipToCountry("NO")).toBe("en");
    expect(localeForShipToCountry("DE")).toBe("en");
    expect(localeForShipToCountry("US")).toBe("en");
    expect(localeForShipToCountry("GB")).toBe("en");
  });

  it("treats missing/invalid codes as English (non-Sweden)", () => {
    expect(localeForShipToCountry(null)).toBe("en");
    expect(localeForShipToCountry("")).toBe("en");
    expect(localeForShipToCountry("XX")).toBe("en");
  });
});

describe("navigationAfterShipToCountryChange", () => {
  it("remaps /vin ↔ /wine when the country forces the other locale", () => {
    expect(navigationAfterShipToCountryChange("/vin", "NO")).toEqual({
      locale: "en",
      href: "/wine",
    });
    expect(navigationAfterShipToCountryChange("/wine", "SE")).toEqual({
      locale: "sv",
      href: "/vin",
    });
  });

  it("remaps /produkt/<handle> ↔ /product/<handle>", () => {
    expect(
      navigationAfterShipToCountryChange("/produkt/some-wine", "DE"),
    ).toEqual({
      locale: "en",
      href: "/product/some-wine",
    });
    expect(
      navigationAfterShipToCountryChange("/product/some-wine", "SE"),
    ).toEqual({
      locale: "sv",
      href: "/produkt/some-wine",
    });
  });

  it("remaps the Swedish home to /en when leaving Sweden", () => {
    expect(navigationAfterShipToCountryChange("/", "NO")).toEqual({
      locale: "en",
      href: "/en",
    });
    expect(navigationAfterShipToCountryChange("/en", "SE")).toEqual({
      locale: "sv",
      href: "/",
    });
  });

  it("reloads in place when the path already matches the new locale", () => {
    expect(navigationAfterShipToCountryChange("/wine", "NO")).toEqual({
      locale: "en",
      href: null,
    });
    expect(navigationAfterShipToCountryChange("/vin", "SE")).toEqual({
      locale: "sv",
      href: null,
    });
  });

  it("uses the existing /checkout ↔ /en/checkout mapping", () => {
    expect(navigationAfterShipToCountryChange("/checkout", "NO")).toEqual({
      locale: "en",
      href: "/en/checkout",
    });
    expect(navigationAfterShipToCountryChange("/en/checkout", "SE")).toEqual({
      locale: "sv",
      href: "/checkout",
    });
  });

  it("reloads in place on unmapped locale-less pages (cookie carries language)", () => {
    expect(navigationAfterShipToCountryChange("/settings/zone", "NO")).toEqual({
      locale: "en",
      href: null,
    });
    expect(navigationAfterShipToCountryChange("/settings/zone", "SE")).toEqual({
      locale: "sv",
      href: null,
    });
  });
});

describe("dirtywine stays out of locale sync", () => {
  it("disables UI localization on dirtywine hosts", () => {
    expect(isUiLocalizationEnabled("dirtywine.se")).toBe(false);
    expect(isUiLocalizationEnabled("www.dirtywine.se")).toBe(false);
    expect(isUiLocalizationEnabled("pactwines.com")).toBe(true);
  });
});
