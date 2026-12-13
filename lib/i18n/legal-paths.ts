import type { AppLocale } from "@/lib/i18n/locale";

/** Public legal pages with distinct SV/EN slugs (all exist under `app/`). */
export const LEGAL_PATH_PAIRS = [
  { sv: "/villkor", en: "/terms" },
  { sv: "/integritetspolicy", en: "/privacy" },
  { sv: "/cookies", en: "/cookie-policy" },
] as const;

export type LegalPath =
  (typeof LEGAL_PATH_PAIRS)[number]["sv"] | (typeof LEGAL_PATH_PAIRS)[number]["en"];

export function switchLegalPath(
  pathname: string,
  newLocale: AppLocale,
): string | null {
  const path = pathname.split("?")[0]?.split("#")[0] || "/";
  for (const pair of LEGAL_PATH_PAIRS) {
    if (path === pair.sv || path === pair.en) {
      return pair[newLocale];
    }
  }
  return null;
}
