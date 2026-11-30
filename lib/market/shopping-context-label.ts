import { countryLabel } from "@/lib/market/country-registry";
import { resolveDisplayCurrencyCode } from "@/lib/shopping-context/currency-policy";

export type ShoppingContextLocale = "sv" | "en";

/** Closed-trigger language token (SV / EN). */
export function shoppingContextLanguageCode(
  locale: ShoppingContextLocale,
): "SV" | "EN" {
  return locale === "en" ? "EN" : "SV";
}

/**
 * Legacy closed trigger: "SE · SEK · SV".
 * Kept for tests/compat; v4 desktop uses formatDesktopPickerTrigger.
 */
export function formatShoppingContextLabel({
  countryCode,
  currencyCode,
  locale,
}: {
  countryCode: string;
  currencyCode: string;
  locale: ShoppingContextLocale;
}): string {
  const cc = countryCode.trim().toUpperCase() || "SE";
  const cur = currencyCode.trim().toUpperCase() || "SEK";
  const lang = shoppingContextLanguageCode(locale);
  return `${cc} · ${cur} · ${lang}`;
}

/** Desktop v4 closed trigger: "Sverige · SEK" (sentence/title case country + currency). */
export function formatDesktopPickerTrigger({
  countryCode,
  currencyCode,
  locale,
}: {
  countryCode: string;
  currencyCode: string;
  locale: ShoppingContextLocale;
}): string {
  const name = countryMenuLabel(countryCode, locale);
  const cur = currencyCode.trim().toUpperCase() || "SEK";
  return `${name} · ${cur}`;
}

/** Mobile context row: "Sverige · SEK · Svenska". */
export function formatMobileContextRow({
  countryCode,
  currencyCode,
  languageLabel,
  locale,
}: {
  countryCode: string;
  currencyCode: string;
  languageLabel: string;
  locale: ShoppingContextLocale;
}): string {
  const name = countryMenuLabel(countryCode, locale);
  const cur = currencyCode.trim().toUpperCase() || "SEK";
  return `${name} · ${cur} · ${languageLabel}`;
}

/**
 * Menu-friendly country name (drops leading "the " from English prose labels).
 */
export function countryMenuLabel(
  countryCode: string | null | undefined,
  locale: ShoppingContextLocale,
): string {
  const raw = countryLabel(countryCode, locale);
  return raw.replace(/^the\s+/i, "");
}

/** Display currency for a ship-to country via the shared policy (no new logic). */
export function displayCurrencyForCountry(
  countryCode: string | null | undefined,
): string {
  return resolveDisplayCurrencyCode({
    countryCode: countryCode ?? undefined,
  });
}
