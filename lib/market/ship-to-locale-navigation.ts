import { getLocalizedPath } from "@/lib/i18n/get-localized-path";
import type { AppLocale } from "@/lib/i18n/locale";
import { alternateLanguagePath } from "@/lib/i18n/localized-paths";
import { localeFromShopPath } from "@/lib/i18n/shop-path-locale";
import { localeForShipToCountry } from "@/lib/i18n/locale-for-ship-to";

export type ShipToLocaleNavigation = {
  locale: AppLocale;
  /** Absolute path to navigate to, or null to reload the current URL. */
  href: string | null;
};

/**
 * After a Ship-to country change, pick the locale and (when needed) a
 * remapped path so path-locked routes (/vin, /produkt, …) show the right
 * language. Uses existing SV↔EN mappings; falls back to alternateLanguagePath
 * when the path locks a different locale but getLocalizedPath has no entry.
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
      return { locale, href: alt };
    }
  }

  return { locale, href: null };
}
