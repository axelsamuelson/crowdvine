import type { AppLocale } from "@/lib/i18n/locale";
import { normalizeCountryCode } from "@/lib/market/country-registry";

/**
 * Default UI language when the visitor picks a Ship-to country.
 * Sweden → Swedish; every other country → English.
 * Manual language choice still wins until the next country change.
 */
export function localeForShipToCountry(
  countryCode: string | null | undefined,
): AppLocale {
  const code = normalizeCountryCode(countryCode);
  return code === "SE" ? "sv" : "en";
}
