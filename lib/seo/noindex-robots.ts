import type { Metadata } from "next";

import { shopSearchParamsRobots } from "@/lib/seo/shop-search-robots";
import type { WineCategory } from "@/lib/wine-category-types";
import { isGrapeOnlyCategory } from "@/lib/wine-grape-categories";

/** Private / session pages that should never appear in search results. */
export const NOINDEX_PAGE_ROBOTS: NonNullable<Metadata["robots"]> = {
  index: false,
  follow: false,
};

/** Low-value pages that should not be indexed but remain crawlable. */
export const NOINDEX_FOLLOW_ROBOTS: NonNullable<Metadata["robots"]> = {
  index: false,
  follow: true,
};

/** Red & White / Red & Orange filter pages (any farming combo). */
const TWO_COLOR_SLUG_PREFIXES: Record<"sv" | "en", readonly string[]> = {
  sv: ["rod-och-vit", "rod-och-orange"],
  en: ["red-and-white", "red-and-orange"],
};

export function isTwoColorCategorySlug(
  slug: string,
  locale: "sv" | "en",
): boolean {
  return TWO_COLOR_SLUG_PREFIXES[locale].some(
    (prefix) =>
      slug === `${prefix}-vin` ||
      slug === `${prefix}-wine` ||
      slug.startsWith(`${prefix}-`),
  );
}

/**
 * Dynamic grape PLPs built from grape names alone — one-line copy, no editorial.
 * Still used for content/analytics signals. Indexability is decided by live wine
 * count (grapeBelowIndexMinimum, Axel 2026-12-15), not by this flag.
 */
export function isThinDynamicGrapeCategory(category: WineCategory): boolean {
  return (
    isGrapeOnlyCategory(category) && !Boolean(category.longDescription?.trim())
  );
}

export function isNoindexCategorySlug(
  slug: string,
  locale: "sv" | "en",
): boolean {
  return isTwoColorCategorySlug(slug, locale);
}

type ShopSearchParams = { [key: string]: string | string[] | undefined };

/**
 * Robots for shop category / collection listings.
 * Empty product sets, and region and grape pages under the live-wine index
 * minimum, are noindex,follow (grapes: Axel 2026-12-15, replaces Meny B).
 */
export function categoryPageRobots(
  slug: string,
  locale: "sv" | "en",
  searchParams?: ShopSearchParams,
  options?: {
    emptyListing?: boolean;
    /** @deprecated Ignored — use grapeBelowIndexMinimum. */
    thinDynamicGrape?: boolean;
    /** Grape PLP with fewer than GRAPE_INDEX_MIN_LIVE live wines. */
    grapeBelowIndexMinimum?: boolean;
    /** Region PLP with fewer than WINE_REGION_INDEX_MIN_LIVE wines. */
    regionBelowIndexMinimum?: boolean;
    /** Colour + farming combo with fewer than WINE_COMBO_INDEX_MIN_LIVE wines. */
    comboBelowIndexMinimum?: boolean;
  },
): NonNullable<Metadata["robots"]> | undefined {
  void options?.thinDynamicGrape;
  if (
    isNoindexCategorySlug(slug, locale) ||
    options?.emptyListing ||
    options?.regionBelowIndexMinimum ||
    options?.grapeBelowIndexMinimum ||
    options?.comboBelowIndexMinimum
  ) {
    return NOINDEX_FOLLOW_ROBOTS;
  }

  return shopSearchParamsRobots(searchParams);
}

/** Prefer noindex,follow when a listing has zero products. */
export function emptyListingRobots(
  searchParams?: ShopSearchParams,
): NonNullable<Metadata["robots"]> {
  return shopSearchParamsRobots(searchParams) ?? NOINDEX_FOLLOW_ROBOTS;
}
