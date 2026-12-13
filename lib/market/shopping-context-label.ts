import {
  countryLabel,
  countryPolicy,
  normalizeCountryCode,
} from "@/lib/market/country-registry";
import { translate } from "@/lib/i18n/messages";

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

/**
 * UI label currency for a ship-to country (matches ApproxShipToPrice).
 * Stripe / server prices stay SEK via resolveDisplayCurrencyCode — do not reuse that here.
 */
export function displayCurrencyForCountry(
  countryCode: string | null | undefined,
): string {
  return countryPolicy(countryCode ?? "SE").displayCurrency;
}

/**
 * Country-picker footnote: SE keeps the local "shown in SEK for …" lines;
 * other countries use converted-from-SEK / pay-in-SEK copy with {currency}.
 */
export function shoppingPricesFootnote(
  locale: ShoppingContextLocale,
  countryCode: string | null | undefined,
  variant: "panel" | "selected" = "panel",
): string {
  const code = normalizeCountryCode(countryCode) ?? "SE";
  const currency = displayCurrencyForCountry(code);
  if (code === "SE") {
    if (variant === "selected") {
      return translate(locale, "shopping.pricesShownForSelectedCountry", {
        currency,
      });
    }
    return translate(locale, "shopping.pricesShownForCountry", {
      currency,
      country: countryMenuLabel(code, locale),
    });
  }
  return translate(locale, "shopping.pricesConvertedFromSek", { currency });
}
