import type { AppLocale } from "@/lib/i18n/locale";
import type { GrapeMenuColor } from "@/lib/nav/grape-color-fallback";

/** Grape index (/vin/druvor, /wine/grapes): every indexable grape page, by colour. */
export type GrapesDirectoryContent = {
  title: string;
  description: string;
  heading: string;
  lead: string;
  shopLabel: string;
  breadcrumbLabel: string;
  groups: Record<GrapeMenuColor | "other", string>;
  wineCount: (count: number) => string;
  linkLabel: string;
};

const SV: GrapesDirectoryContent = {
  title: "Druvor i naturvin — alla druvor i sortimentet",
  description:
    "Alla druvor i PACT:s sortiment av naturvin, ordnade efter röda, vita och grå druvor, med antal viner per druva.",
  heading: "Druvor i naturvin",
  lead:
    "Här är druvorna i vårt nuvarande sortiment av naturvin, ordnade efter röda, vita och grå druvor. Varje druvsida visar de viner som är gjorda på druvan, och siffran anger hur många viner som finns just nu. Listan följer sortimentet, så druvor tillkommer och försvinner när vinerna ändras.",
  shopLabel: "Alla naturviner",
  breadcrumbLabel: "Druvor",
  groups: {
    red: "Röda druvor",
    white: "Vita druvor",
    grey: "Grå druvor",
    other: "Övriga druvor",
  },
  wineCount: (count) => (count === 1 ? "1 vin" : `${count} viner`),
  linkLabel: "Alla druvor",
};

const EN: GrapesDirectoryContent = {
  title: "Grapes in natural wine — every grape in our range",
  description:
    "Every grape in PACT's natural wine range, grouped into red, white and grey grapes, with the number of wines per grape.",
  heading: "Grapes in natural wine",
  lead:
    "These are the grapes in our current natural wine range, grouped into red, white and grey grapes. Each grape page shows the wines made from that grape, and the number tells you how many wines are available right now. The list follows the range, so grapes come and go as the wines change.",
  shopLabel: "Shop",
  breadcrumbLabel: "Grapes",
  groups: {
    red: "Red grapes",
    white: "White grapes",
    grey: "Grey grapes",
    other: "Other grapes",
  },
  wineCount: (count) => (count === 1 ? "1 wine" : `${count} wines`),
  linkLabel: "All grapes",
};

export function grapesDirectoryContentForLocale(locale: AppLocale): GrapesDirectoryContent {
  return locale === "en" ? EN : SV;
}

export function grapeIndexPathForLocale(locale: AppLocale): "/vin/druvor" | "/wine/grapes" {
  return locale === "en" ? "/wine/grapes" : "/vin/druvor";
}

/** Grape index PLP — full-width, no shop filter rail (Inès 2026-12-18). */
export function isGrapeIndexPath(pathname: string): boolean {
  return pathname === "/vin/druvor" || pathname === "/wine/grapes";
}

export function grapeIndexUrls(baseUrl: string) {
  return {
    sv: `${baseUrl}/vin/druvor`,
    en: `${baseUrl}/wine/grapes`,
    xDefault: `${baseUrl}/wine/grapes`,
  };
}

export const GRAPE_GROUP_ORDER: ReadonlyArray<GrapeMenuColor | "other"> = [
  "red",
  "white",
  "grey",
  "other",
];

/** Language switch between the two grape index paths; null for other paths. */
export function switchGrapeIndexPath(pathname: string, newLocale: AppLocale): string | null {
  if (pathname !== "/vin/druvor" && pathname !== "/wine/grapes") return null;
  return grapeIndexPathForLocale(newLocale);
}
