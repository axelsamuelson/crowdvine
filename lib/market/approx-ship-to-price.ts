import { countryPolicy } from "@/lib/market/country-registry";
import { convertSekForDisplay } from "@/lib/shopping-context/currency-convert";
import { fallbackSekToDisplayRate } from "@/lib/shopping-context/currency-policy";

/** "ca 25 EUR" when Ship to is not Sweden. Null keeps the SEK price. */
export function formatShipToLocalPrice(
  sek: number,
  countryCode: string | null,
): string | null {
  if (!countryCode || countryCode === "SE" || !Number.isFinite(sek)) return null;
  const currency = countryPolicy(countryCode).displayCurrency;
  if (!currency || currency === "SEK") return null;
  const rate = fallbackSekToDisplayRate(currency);
  if (!rate || rate <= 0 || rate === 1) return null;
  const amount = Math.round(convertSekForDisplay(sek, currency, rate));
  const amountLabel = new Intl.NumberFormat("sv-SE", {
    maximumFractionDigits: 0,
    minimumFractionDigits: 0,
  }).format(amount);
  return `ca ${amountLabel} ${currency}`;
}

/** SEK amount as "N kr" (Sweden list/cart child; not shown beside foreign prices). */
export function formatSekBeside(sek: number): string {
  const amount = new Intl.NumberFormat("sv-SE", {
    maximumFractionDigits: 0,
    minimumFractionDigits: 0,
  }).format(Math.round(sek));
  return `${amount} kr`;
}
