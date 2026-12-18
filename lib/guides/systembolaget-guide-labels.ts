import {
  primaryStyleLabel,
  type PrimaryStyleCategory,
  type SystembolagetGuideWine,
} from "@/lib/systembolaget/guide-wines";
import type { AppLocale } from "@/lib/i18n/locale";

function styleCategoryForWine(
  wine: SystembolagetGuideWine,
): PrimaryStyleCategory | null {
  if (wine.primary_style) return wine.primary_style;
  const category = wine.category;
  if (
    category === "red" ||
    category === "white" ||
    category === "orange" ||
    category === "rose" ||
    category === "sparkling" ||
    category === "budget"
  ) {
    return category;
  }
  return null;
}

/** Sentence-case style for table meta (e.g. Rött). */
export function guideWineStyleLabel(
  wine: SystembolagetGuideWine,
  locale: AppLocale,
): string | null {
  const fromCategory = primaryStyleLabel(styleCategoryForWine(wine), locale);
  if (fromCategory) return fromCategory;
  return wine.category_level_2?.trim() || null;
}

/** Uppercase style badge for card image area (e.g. RÖTT). */
export function cardStyleBadge(
  wine: SystembolagetGuideWine,
  locale: AppLocale,
): string | null {
  const label = guideWineStyleLabel(wine, locale);
  if (!label) return null;
  return label.toLocaleUpperCase(locale === "sv" ? "sv-SE" : "en-GB");
}

/** Always show volume including 750 ml (spec §3). NBSP keeps number + unit together. */
export function formatGuideVolumeMl(
  volumeMl: number | null | undefined,
): string | null {
  if (volumeMl == null || !Number.isFinite(volumeMl) || volumeMl <= 0) {
    return null;
  }
  const ml = Math.round(volumeMl);
  if (ml === 1000) return "1\u00a0liter";
  if (ml >= 1000 && ml % 1000 === 0) return `${ml / 1000}\u00a0liter`;
  return `${ml}\u00a0ml`;
}

export function formatGuidePrice(price: number | null | undefined): string | null {
  if (price == null || !Number.isFinite(Number(price))) return null;
  const value = Number(price);
  const asInt = Math.round(value);
  if (Math.abs(value - asInt) < 0.001) return `${asInt} kr`;
  return `${value} kr`;
}
