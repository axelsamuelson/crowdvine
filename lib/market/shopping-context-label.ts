import { resolveDisplayCurrencyCode } from "@/lib/shopping-context/currency-policy";

export type ShoppingContextLocale = "sv" | "en";

/** Closed-trigger language token (SV / EN), matching menu uppercase style. */
export function shoppingContextLanguageCode(
  locale: ShoppingContextLocale,
): "SV" | "EN" {
  return locale === "en" ? "EN" : "SV";
}

/**
 * Closed trigger label: "SE · SEK · SV".
 * Currency must come from resolveDisplayCurrencyCode for the active country
 * (today always SEK — do not invent a parallel currency chooser).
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

/** Display currency for a ship-to country via the shared policy (no new logic). */
export function displayCurrencyForCountry(
  countryCode: string | null | undefined,
): string {
  return resolveDisplayCurrencyCode({
    countryCode: countryCode ?? undefined,
  });
}
