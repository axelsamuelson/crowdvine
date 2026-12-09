import { getLocalizedPath } from "@/lib/i18n/get-localized-path";
import type { AppLocale } from "@/lib/i18n/locale";
import { alternateLanguagePath } from "@/lib/i18n/localized-paths";
import { homePathForLocale } from "@/lib/i18n/localized-routes";
import { localeFromShopPath } from "@/lib/i18n/shop-path-locale";
import { localeForShipToCountry } from "@/lib/i18n/locale-for-ship-to";

export type ShipToLocaleNavigation = {
  locale: AppLocale;
  /** Absolute path to navigate to, or null to reload the current URL. */
  href: string | null;
};

function isHomePath(pathname: string): boolean {
  return pathname === "/" || pathname === "/en";
}

/**
 * After a Ship-to country change, pick the locale and (when needed) a
 * remapped path so path-locked routes (/vin, /produkt, …) show the right
 * language. Uses existing SV↔EN mappings; falls back to alternateLanguagePath
 * when the path locks a different locale but getLocalizedPath has no entry.
 *
 * If that fallback would send a non-home page to the homepage, return
 * `href: null` so the current page reloads in place with the new locale cookie.
 */
export function navigationAfterShipToCountryChange(
  pathname: string,
  countryCode: string,
): ShipToLocaleNavigation {
  const locale = localeForShipToCountry(countryCode);
  const path = pathname.split("?")[0]?.split("#")[0] || "/";

  const mapped = getLocalizedPath(path, locale);
  if (mapped && mapped !== path) {
    return { locale, href: mapped };
  }

  const pathLocale = localeFromShopPath(path);
  if (pathLocale && pathLocale !== locale) {
    const alt = alternateLanguagePath(path, locale);
    if (alt !== path) {
      // Never dump path-locked pages onto `/` or `/en` by accident.
      if (
        (isHomePath(alt) || alt === homePathForLocale(locale)) &&
        !isHomePath(path)
      ) {
        return { locale, href: null };
      }
      return { locale, href: alt };
    }
  }

  return { locale, href: null };
}
