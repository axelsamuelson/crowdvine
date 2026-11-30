import type { AppLocale } from "@/lib/i18n/locale";
import type { MegaMenuColumn, MegaMenuLink } from "@/lib/nav/shop-mega-menu";
import { PRODUCER_BOXES_PATH } from "@/lib/producer-boxes/config";

export type MobileMenuLink = {
  href: string;
  labelKey: string;
  /** Short display label override when not taken from i18n alone. */
  label?: string;
};

/** Locked Stil / Style PLP targets (no Rosé). Existing category URLs only. */
export const STYLE_PLP_LINKS: Record<
  AppLocale,
  readonly { href: string; labelKey: string }[]
> = {
  sv: [
    { href: "/vin/rott-naturvin", labelKey: "nav.styleRed" },
    { href: "/vin/vitt-naturvin", labelKey: "nav.styleWhite" },
    { href: "/vin/orange-naturvin", labelKey: "nav.styleOrange" },
    { href: "/vin/mousserande-vin", labelKey: "nav.styleSparkling" },
    { href: "/vin/pet-nat", labelKey: "nav.stylePetNat" },
  ],
  en: [
    { href: "/wine/red-natural-wine", labelKey: "nav.styleRed" },
    { href: "/wine/white-natural-wine", labelKey: "nav.styleWhite" },
    { href: "/wine/orange-natural-wine", labelKey: "nav.styleOrange" },
    { href: "/wine/sparkling-wine", labelKey: "nav.styleSparkling" },
    { href: "/wine/pet-nat", labelKey: "nav.stylePetNat" },
  ],
} as const;

export const BOX_PATH = PRODUCER_BOXES_PATH;

/** Countries in the Del B / v4 picker grid (left then right column). */
export const PICKER_COUNTRIES_LEFT = [
  "SE",
  "US",
  "GB",
  "CA",
  "AU",
] as const;
export const PICKER_COUNTRIES_RIGHT = [
  "NO",
  "DE",
  "FR",
  "ES",
  "NL",
] as const;

export function megaColumnLinks(
  columns: readonly MegaMenuColumn[],
  id: MegaMenuColumn["id"],
): MegaMenuLink[] {
  return columns.find((column) => column.id === id)?.links ?? [];
}

/** Region / grape rows for mobile subpages — reuse mega column hrefs. */
export function mobileRegionLinks(
  columns: readonly MegaMenuColumn[],
): MegaMenuLink[] {
  return megaColumnLinks(columns, "region");
}

/**
 * Keep a trailing "(…)" group on one line (e.g. Sydvästra Frankrike + (Sud-Ouest)).
 * Returns plain parts for a nowrap span — does not change the visible/SSR string.
 */
export function splitTrailingParenGroup(
  label: string,
): { lead: string; paren: string } | null {
  const match = label.match(/^(.*?)(\s*)(\([^)]+\))\s*$/u);
  if (!match || !match[1]?.trim() || !match[3]) return null;
  return { lead: `${match[1]}${match[2] ?? ""}`, paren: match[3] };
}

export function mobileGrapeLinks(
  columns: readonly MegaMenuColumn[],
): MegaMenuLink[] {
  return megaColumnLinks(columns, "grape");
}
