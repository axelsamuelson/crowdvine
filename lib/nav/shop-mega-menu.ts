import type { AppLocale } from "@/lib/i18n/locale";
import { pickPopularGrapes } from "@/lib/analytics/grape-pdp-rank";
import {
  getCachedProductViewStatsByWineId,
  productViewStatsFromRecord,
} from "@/lib/analytics/product-view-stats";
import {
  countWinesForFilter,
  getShopMenuCatalog,
  type ShopMenuCatalog,
} from "@/lib/nav/shop-menu-catalog";
import { SHOP_ROOT_LABEL } from "@/lib/nav/shop-root-label";
import { PRODUCER_BOXES_PATH } from "@/lib/producer-boxes/config";
import {
  isNoindexCategorySlug,
  isThinDynamicGrapeCategory,
} from "@/lib/seo/noindex-robots";
import { indexableRegionLinksFromCounts } from "@/lib/shop/indexable-region-links";
import { getCategoryUrlForGrape } from "@/lib/wine-categories";
import { getWineCategoryEn, getWineCategorySv } from "@/lib/wine-categories";
import {
  WINE_REGIONS,
  wineRegionBySlug,
  wineRegionPagePath,
} from "@/lib/wine-regions";

export type MegaMenuLink = {
  href: string;
  label: string;
};

export type MegaMenuColumn = {
  id: "colour" | "region" | "grape" | "explore";
  heading: string;
  links: MegaMenuLink[];
};

/**
 * There is no shop listing of new arrivals. /guider/nya-naturviner-systembolaget
 * is a Systembolaget guide, not a product listing, so it is not linked here.
 */
export const NEW_WINES_LISTING_PATH: string | null = null;

const HEADINGS: Record<AppLocale, Record<MegaMenuColumn["id"], string>> = {
  sv: {
    colour: "FÄRG OCH STIL",
    region: "Region",
    grape: "Druva",
    explore: "Utforska",
  },
  en: {
    colour: "COLOUR AND STYLE",
    region: "Region",
    grape: "Grape",
    explore: "Explore",
  },
};

const COLOUR_SLUGS = {
  sv: [
    { slug: "rott-naturvin", label: "Rött naturvin" },
    { slug: "vitt-naturvin", label: "Vitt naturvin" },
    { slug: "orange-naturvin", label: "Orange vin" },
    { slug: "mousserande-vin", label: "Mousserande vin" },
    { slug: "pet-nat", label: "Pet nat" },
  ],
  en: [
    { slug: "red-natural-wine", label: "Red natural wine" },
    { slug: "white-natural-wine", label: "White natural wine" },
    { slug: "orange-natural-wine", label: "Orange wine" },
    { slug: "sparkling-wine", label: "Sparkling wine" },
    { slug: "pet-nat", label: "Pet nat" },
  ],
} as const;

/** Fallback grape labels when PDP stats / catalog wines are unavailable. */
const FALLBACK_GRAPE_NAMES = [
  "Grenache",
  "Carignan",
  "Cinsault",
  "Syrah",
  "Gamay",
  "Grenache Blanc",
  "Roussanne",
] as const;

const EXPLORE_BOX = {
  sv: { href: PRODUCER_BOXES_PATH.sv, label: "Naturvinslåda" },
  en: { href: PRODUCER_BOXES_PATH.en, label: "Natural wine box" },
} as const;

export function rankMegaMenuRegions(
  links: Array<MegaMenuLink & { count: number }>,
  max = 8,
): MegaMenuLink[] {
  return [...links]
    .sort(
      (a, b) =>
        b.count - a.count || a.label.localeCompare(b.label, "sv"),
    )
    .slice(0, max)
    .map(({ href, label }) => ({ href, label }));
}

function shopPrefix(locale: AppLocale): string {
  return locale === "en" ? "/wine" : "/vin";
}

function categoryIsListed(
  locale: AppLocale,
  slug: string,
  catalog: ShopMenuCatalog | null,
  options?: { allowThinDynamicGrape?: boolean },
): boolean {
  if (isNoindexCategorySlug(slug, locale)) return false;
  const category =
    locale === "sv" ? getWineCategorySv(slug) : getWineCategoryEn(slug);
  if (!category) return false;
  if (
    !options?.allowThinDynamicGrape &&
    isThinDynamicGrapeCategory(category)
  ) {
    return false;
  }
  if (!catalog) return true;
  return countWinesForFilter(catalog.wines, category.filter) > 0;
}

function listedLinks(
  locale: AppLocale,
  entries: readonly { slug: string; label: string }[],
  catalog: ShopMenuCatalog | null,
): MegaMenuLink[] {
  return entries
    .filter((entry) => categoryIsListed(locale, entry.slug, catalog))
    .map((entry) => ({
      href: `${shopPrefix(locale)}/${entry.slug}`,
      label: entry.label,
    }));
}

function regionLinks(
  locale: AppLocale,
  catalog: ShopMenuCatalog | null,
): MegaMenuLink[] {
  if (!catalog) {
    return WINE_REGIONS.map((region) => ({
      href: wineRegionPagePath(region.slug, locale),
      label: locale === "sv" ? region.labelSv : region.labelEn,
    }));
  }
  const counts = new Map(Object.entries(catalog.regionCounts));
  const ranked = indexableRegionLinksFromCounts(locale, counts).map((link) => {
    const region = wineRegionBySlug(link.slug);
    return {
      href: link.href,
      label: link.label,
      count: region ? (counts.get(region.value) ?? 0) : 0,
    };
  });
  return rankMegaMenuRegions(ranked);
}

function grapeHasSellableWine(
  grapeName: string,
  catalog: ShopMenuCatalog | null,
): boolean {
  if (!catalog) return true;
  return catalog.wines.some(
    (wine) =>
      wine.available_for_sale !== false &&
      countWinesForFilter([wine], { filterGrape: grapeName }) > 0,
  );
}

/** Build grape mega-menu links from ranked grape names. */
export function grapeLinksFromNames(
  locale: AppLocale,
  grapeNames: readonly string[],
  catalog: ShopMenuCatalog | null,
): MegaMenuLink[] {
  return grapeNames
    .filter((name) => grapeHasSellableWine(name, catalog))
    .map((name) => ({
      href: getCategoryUrlForGrape(name, locale),
      label: name,
    }));
}

export function columnsFromCatalog(
  locale: AppLocale,
  catalog: ShopMenuCatalog | null,
  options?: { grapeLinks?: MegaMenuLink[] },
): MegaMenuColumn[] {
  const shopLive = catalog ? catalog.shopLive : true;
  const colour = listedLinks(locale, COLOUR_SLUGS[locale], catalog);
  const grapes =
    options?.grapeLinks ??
    grapeLinksFromNames(locale, FALLBACK_GRAPE_NAMES, catalog);
  const regions = regionLinks(locale, catalog);
  const boxesLive = catalog ? catalog.boxesLive : true;

  const colourLinks: MegaMenuLink[] = [
    ...(shopLive
      ? [{ href: shopPrefix(locale), label: SHOP_ROOT_LABEL[locale] }]
      : []),
    ...colour,
  ];
  // Guider/Guides already live in the top header — keep Utforska for shop links only.
  const explore: MegaMenuLink[] = [
    ...(boxesLive ? [EXPLORE_BOX[locale]] : []),
  ];

  const columns: MegaMenuColumn[] = [
    { id: "colour", heading: HEADINGS[locale].colour, links: colourLinks },
    { id: "region", heading: HEADINGS[locale].region, links: regions },
    { id: "grape", heading: HEADINGS[locale].grape, links: grapes },
    { id: "explore", heading: HEADINGS[locale].explore, links: explore },
  ];
  return columns.filter((column) => column.links.length > 0);
}

async function loadPopularGrapeNames(
  catalog: ShopMenuCatalog | null,
): Promise<string[]> {
  if (!catalog?.wines.length) {
    return [...FALLBACK_GRAPE_NAMES];
  }
  try {
    const record = await getCachedProductViewStatsByWineId();
    const views = productViewStatsFromRecord(record);
    const ranked = pickPopularGrapes(
      catalog.wines.map((wine) => ({
        id: wine.id,
        grape_varieties: wine.grape_varieties,
        available_for_sale: wine.available_for_sale,
      })),
      views,
    );
    if (ranked.length === 0) return [...FALLBACK_GRAPE_NAMES];
    return ranked.map((grape) => grape.title);
  } catch (error) {
    console.error("[shop-mega] grape rank", error);
    return [...FALLBACK_GRAPE_NAMES];
  }
}

/** Header mega menu. Empty or noindex categories are omitted. */
export async function getShopMegaMenu(): Promise<{
  sv: MegaMenuColumn[];
  en: MegaMenuColumn[];
}> {
  const catalog = await getShopMenuCatalog();
  const grapeNames = await loadPopularGrapeNames(catalog);
  return {
    sv: columnsFromCatalog("sv", catalog, {
      grapeLinks: grapeLinksFromNames("sv", grapeNames, catalog),
    }),
    en: columnsFromCatalog("en", catalog, {
      grapeLinks: grapeLinksFromNames("en", grapeNames, catalog),
    }),
  };
}
