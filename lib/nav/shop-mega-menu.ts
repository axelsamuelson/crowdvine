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
  GRAPE_INDEX_MIN_LIVE,
  getGrapeLiveCounts,
  grapeCountFor,
} from "@/lib/seo/grape-indexability";
import { isNoindexCategorySlug } from "@/lib/seo/noindex-robots";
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
  id: "colour" | "region" | "grape" | "producers";
  heading: string;
  links: MegaMenuLink[];
  /** Optional trailing control that opens an in-panel directory (not a URL). */
  allAction?: {
    label: string;
    countLabel: string;
    target: "producers" | "grapes";
  };
};

/**
 * There is no shop listing of new arrivals. /guider/nya-naturviner-systembolaget
 * is a Systembolaget guide, not a product listing, so it is not linked here.
 */
export const NEW_WINES_LISTING_PATH: string | null = null;

const HEADINGS: Record<AppLocale, Record<MegaMenuColumn["id"], string>> = {
  sv: {
    colour: "Färg och stil",
    region: "Region",
    grape: "Druva",
    producers: "Producenter",
  },
  en: {
    colour: "Colour and style",
    region: "Region",
    grape: "Grape",
    producers: "Producers",
  },
};

/** Desktop colour/style rows (long labels). Rosé appended when category exists in code. */
const COLOUR_SLUGS_DESKTOP = {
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

const ROSE_SLUG = {
  sv: { slug: "rose-naturvin", label: "Rosé naturvin" },
  en: { slug: "rose-natural-wine", label: "Rosé natural wine" },
} as const;

const EXPLORE_BOX = {
  sv: { href: PRODUCER_BOXES_PATH.sv, label: "Naturvinslådor" },
  en: { href: PRODUCER_BOXES_PATH.en, label: "Natural wine boxes" },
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

/** True when the Rosé PLP category is defined in code (not a runtime fetch). */
export function roseCategoryDefinedInCode(locale: AppLocale): boolean {
  const slug = ROSE_SLUG[locale].slug;
  return Boolean(
    locale === "sv" ? getWineCategorySv(slug) : getWineCategoryEn(slug),
  );
}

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
): boolean {
  if (isNoindexCategorySlug(slug, locale)) return false;
  const category =
    locale === "sv" ? getWineCategorySv(slug) : getWineCategoryEn(slug);
  if (!category) return false;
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

function colourEntries(locale: AppLocale): { slug: string; label: string }[] {
  const base = [...COLOUR_SLUGS_DESKTOP[locale]];
  if (roseCategoryDefinedInCode(locale)) {
    // Insert Rosé after White (index 1).
    base.splice(2, 0, ROSE_SLUG[locale]);
  }
  return base;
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
  options?: {
    grapeLinks?: MegaMenuLink[];
    producerLinks?: MegaMenuLink[];
    grapeCount?: number;
    producerCount?: number;
  },
): MegaMenuColumn[] {
  const shopLive = catalog ? catalog.shopLive : true;
  const colour = listedLinks(locale, colourEntries(locale), catalog);
  const grapes =
    options?.grapeLinks ??
    grapeLinksFromNames(locale, FALLBACK_GRAPE_NAMES, catalog);
  const regions = regionLinks(locale, catalog);
  const boxesLive = catalog ? catalog.boxesLive : true;
  const producers = options?.producerLinks ?? [];

  const colourLinks: MegaMenuLink[] = [
    ...(shopLive
      ? [{ href: shopPrefix(locale), label: SHOP_ROOT_LABEL[locale] }]
      : []),
    ...colour,
    ...(boxesLive ? [EXPLORE_BOX[locale]] : []),
  ];

  const grapeCount = options?.grapeCount ?? grapes.length;
  const producerCount = options?.producerCount ?? producers.length;

  const columns: MegaMenuColumn[] = [
    { id: "colour", heading: HEADINGS[locale].colour, links: colourLinks },
    { id: "region", heading: HEADINGS[locale].region, links: regions },
    {
      id: "grape",
      heading: HEADINGS[locale].grape,
      links: grapes,
      allAction: {
        label: locale === "sv" ? "Alla druvor" : "All grapes",
        countLabel: String(grapeCount),
        target: "grapes",
      },
    },
    {
      id: "producers",
      heading: HEADINGS[locale].producers,
      links: producers,
      allAction: {
        label: locale === "sv" ? "Alla producenter" : "All producers",
        countLabel: String(producerCount),
        target: "producers",
      },
    },
  ];
  return columns.filter(
    (column) => column.links.length > 0 || Boolean(column.allAction),
  );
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
export async function getShopMegaMenu(options?: {
  popularProducersSv?: MegaMenuLink[];
  popularProducersEn?: MegaMenuLink[];
  producerCount?: number;
  grapeCount?: number;
}): Promise<{
  sv: MegaMenuColumn[];
  en: MegaMenuColumn[];
}> {
  const catalog = await getShopMenuCatalog();
  // The menu never links to a noindex grape page (Axel 2026-12-15): same live
  // count source as the grape page robots. Fails closed to no grape links.
  const grapeCounts = await getGrapeLiveCounts().catch(() => new Map<string, number>());
  const grapeNames = (await loadPopularGrapeNames(catalog)).filter(
    (name) => grapeCountFor(grapeCounts, name) >= GRAPE_INDEX_MIN_LIVE,
  );
  return {
    sv: columnsFromCatalog("sv", catalog, {
      grapeLinks: grapeLinksFromNames("sv", grapeNames, catalog),
      producerLinks: options?.popularProducersSv ?? [],
      grapeCount: options?.grapeCount,
      producerCount: options?.producerCount,
    }),
    en: columnsFromCatalog("en", catalog, {
      grapeLinks: grapeLinksFromNames("en", grapeNames, catalog),
      producerLinks: options?.popularProducersEn ?? [],
      grapeCount: options?.grapeCount,
      producerCount: options?.producerCount,
    }),
  };
}
