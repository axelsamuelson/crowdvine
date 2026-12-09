import { afterEach, describe, expect, it, vi } from "vitest";

import { localeForShipToCountry } from "@/lib/i18n/locale-for-ship-to";
import { getLocalizedPath } from "@/lib/i18n/get-localized-path";
import { homePathForLocale } from "@/lib/i18n/localized-routes";
import { localeFromShopPath } from "@/lib/i18n/shop-path-locale";
import { chooseShipToCountry } from "@/lib/market/choose-ship-to-country";
import { navigationAfterShipToCountryChange } from "@/lib/market/ship-to-locale-navigation";
import {
  SHIP_TO_SCROLL_STORAGE_KEY,
  saveShipToScrollPosition,
} from "@/lib/market/ship-to-scroll";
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

  it("remaps legal pairs /villkor↔/terms, /integritetspolicy↔/privacy, /cookies↔/cookie-policy", () => {
    expect(navigationAfterShipToCountryChange("/villkor", "NO")).toEqual({
      locale: "en",
      href: "/terms",
    });
    expect(navigationAfterShipToCountryChange("/terms", "SE")).toEqual({
      locale: "sv",
      href: "/villkor",
    });
    expect(
      navigationAfterShipToCountryChange("/integritetspolicy", "NO"),
    ).toEqual({
      locale: "en",
      href: "/privacy",
    });
    expect(navigationAfterShipToCountryChange("/privacy", "SE")).toEqual({
      locale: "sv",
      href: "/integritetspolicy",
    });
    expect(navigationAfterShipToCountryChange("/cookies", "NO")).toEqual({
      locale: "en",
      href: "/cookie-policy",
    });
    expect(navigationAfterShipToCountryChange("/cookie-policy", "SE")).toEqual({
      locale: "sv",
      href: "/cookies",
    });
  });

  it("reloads in place when alternate would fall back to the homepage", () => {
    // Path-locked EN portal segment with no SV twin — must not dump onto `/`.
    expect(
      navigationAfterShipToCountryChange("/producer/settings", "SE"),
    ).toEqual({
      locale: "sv",
      href: null,
    });
  });

  it("keeps known Swedish content routes off the homepage when switching", () => {
    const expected: Record<string, string> = {
      "/om-oss": "/about",
      "/guider": "/guides",
      "/producenter": "/producers",
      "/villkor": "/terms",
      "/integritetspolicy": "/privacy",
      "/cookies": "/cookie-policy",
      "/vin": "/wine",
    };
    for (const [path, href] of Object.entries(expected)) {
      expect(navigationAfterShipToCountryChange(path, "NO")).toEqual({
        locale: "en",
        href,
      });
      expect(href).not.toBe(homePathForLocale("en"));
    }
  });
});

describe("getLocalizedPath legal + content pairs", () => {
  it("maps legal and about twins", () => {
    expect(getLocalizedPath("/villkor", "en")).toBe("/terms");
    expect(getLocalizedPath("/terms", "sv")).toBe("/villkor");
    expect(getLocalizedPath("/integritetspolicy", "en")).toBe("/privacy");
    expect(getLocalizedPath("/privacy", "sv")).toBe("/integritetspolicy");
    expect(getLocalizedPath("/cookies", "en")).toBe("/cookie-policy");
    expect(getLocalizedPath("/cookie-policy", "sv")).toBe("/cookies");
    expect(getLocalizedPath("/om-oss", "en")).toBe("/about");
    expect(getLocalizedPath("/about", "sv")).toBe("/om-oss");
    expect(getLocalizedPath("/guider", "en")).toBe("/guides");
    expect(getLocalizedPath("/producenter", "en")).toBe("/producers");
  });
});

describe("chooseShipToCountry navigation", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("uses location.replace with query and hash preserved", async () => {
    const replace = vi.fn();
    const assign = vi.fn();
    const reload = vi.fn();
    const storage = new Map<string, string>();
    const sessionStorageMock = {
      setItem: (k: string, v: string) => storage.set(k, v),
      getItem: (k: string) => storage.get(k) ?? null,
      removeItem: (k: string) => storage.delete(k),
    };

    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true }));
    vi.stubGlobal("document", { cookie: "" });
    vi.stubGlobal("sessionStorage", sessionStorageMock);
    vi.stubGlobal("window", {
      location: {
        pathname: "/villkor",
        search: "?from=footer",
        hash: "#fragor",
        hostname: "pactwines.com",
        replace,
        assign,
        reload,
      },
      scrollY: 420,
      sessionStorage: sessionStorageMock,
    });

    await chooseShipToCountry("NO", "/villkor");

    expect(assign).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
    expect(replace).toHaveBeenCalledWith("/terms?from=footer#fragor");
    expect(storage.get(SHIP_TO_SCROLL_STORAGE_KEY)).toBe("420");
  });

  it("reloads in place (no replace to home) for homepage-fallback paths", async () => {
    const replace = vi.fn();
    const reload = vi.fn();

    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true }));
    vi.stubGlobal("document", { cookie: "" });
    vi.stubGlobal("window", {
      location: {
        pathname: "/producer/settings",
        search: "",
        hash: "",
        hostname: "pactwines.com",
        replace,
        assign: vi.fn(),
        reload,
      },
      scrollY: 0,
      sessionStorage: {
        setItem: vi.fn(),
        getItem: vi.fn(),
        removeItem: vi.fn(),
      },
    });

    await chooseShipToCountry("SE", "/producer/settings");

    expect(replace).not.toHaveBeenCalled();
    expect(reload).toHaveBeenCalled();
  });
});

describe("saveShipToScrollPosition", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("stores rounded scrollY", () => {
    const storage = new Map<string, string>();
    vi.stubGlobal("window", {
      scrollY: 1500.7,
      sessionStorage: {
        setItem: (k: string, v: string) => storage.set(k, v),
      },
    });
    saveShipToScrollPosition();
    expect(storage.get(SHIP_TO_SCROLL_STORAGE_KEY)).toBe("1501");
  });
});

describe("dirtywine stays out of locale sync", () => {
  it("disables UI localization on dirtywine hosts", () => {
    expect(isUiLocalizationEnabled("dirtywine.se")).toBe(false);
    expect(isUiLocalizationEnabled("www.dirtywine.se")).toBe(false);
    expect(isUiLocalizationEnabled("pactwines.com")).toBe(true);
  });
});

describe("path-locale awareness for legal pages", () => {
  it("recognizes legal SV/EN paths", () => {
    expect(localeFromShopPath("/villkor")).toBe("sv");
    expect(localeFromShopPath("/terms")).toBe("en");
    expect(localeFromShopPath("/integritetspolicy")).toBe("sv");
    expect(localeFromShopPath("/privacy")).toBe("en");
    expect(localeFromShopPath("/cookies")).toBe("sv");
    expect(localeFromShopPath("/cookie-policy")).toBe("en");
  });
});
