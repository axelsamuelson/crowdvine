import type { AppLocale } from "@/lib/i18n/locale";
import { getLiveWineRegionCountsMap } from "@/lib/wine-region-live-counts";
import type { WineCategory } from "@/lib/wine-category-types";
import {
  getLinkableWineRegions,
  wineRegionPageH1,
  wineRegionPagePath,
} from "@/lib/wine-regions";
import {
  WINE_CATEGORIES_EN,
  WINE_CATEGORIES_SV,
} from "@/lib/wine-categories";
import {
  GENERATED_SHOP_FILTER_SLUGS,
  isWineRegionShopCategory,
} from "@/lib/wine-shop-filter-categories";
import { isGrapeOnlyCategory } from "@/lib/wine-grape-categories";

export type CategoryExploreLink = {
  href: string;
  label: string;
};

const COLOR_HUB_SLUGS_SV = [
  "rott-naturvin",
  "vitt-naturvin",
  "orange-naturvin",
  "rose-naturvin",
] as const;

const COLOR_HUB_SLUGS_EN = [
  "red-natural-wine",
  "white-natural-wine",
  "orange-natural-wine",
  "rose-natural-wine",
] as const;

const STYLE_HUB_SLUGS_SV = ["mousserande-vin", "pet-nat"] as const;

const STYLE_HUB_SLUGS_EN = ["sparkling-wine", "pet-nat"] as const;

const FARMING_HUB_SLUGS_SV = [
  "ekologiskt-vin",
  "biodynamiskt-vin",
] as const;

const FARMING_HUB_SLUGS_EN = [
  "organic-wine",
  "biodynamic-wine",
] as const;

const FARMING_HUB_COLOR_SLUGS: Record<string, readonly string[]> = {
  "ekologiskt-vin": ["rott-ekologiskt-vin", "vitt-ekologiskt-vin", "orange-ekologiskt-vin"],
  "biodynamiskt-vin": ["rott-biodynamiskt-vin", "vitt-biodynamiskt-vin", "orange-biodynamiskt-vin"],
  "organic-wine": ["red-organic-wine", "white-organic-wine", "orange-organic-wine"],
  "biodynamic-wine": ["red-biodynamic-wine", "white-biodynamic-wine", "orange-biodynamic-wine"],
};

const RED_GRAPE_SLUGS = new Set([
  "carignan-naturvin",
  "carignan-natural-wine",
  "grenache",
  "syrah",
  "cinsault",
]);

const COLOR_HUB_GRAPE_SLUGS: Record<string, readonly string[]> = {
  naturvin: ["carignan-naturvin", "grenache", "cinsault"],
  "rott-naturvin": ["carignan-naturvin", "grenache", "syrah"],
  "vitt-naturvin": ["grenache-blanc"],
  "orange-naturvin": ["grenache-blanc"],
  "natural-wine": ["carignan-natural-wine", "grenache", "cinsault"],
  "red-natural-wine": ["carignan-natural-wine", "grenache", "syrah"],
  "white-natural-wine": ["grenache-blanc"],
  "orange-natural-wine": ["grenache-blanc"],
};

function categoriesForLocale(locale: AppLocale) {
  return locale === "sv" ? WINE_CATEGORIES_SV : WINE_CATEGORIES_EN;
}

function colorHubSlugs(locale: AppLocale): readonly string[] {
  return locale === "sv" ? COLOR_HUB_SLUGS_SV : COLOR_HUB_SLUGS_EN;
}

function farmingHubSlugs(locale: AppLocale): readonly string[] {
  return locale === "sv" ? FARMING_HUB_SLUGS_SV : FARMING_HUB_SLUGS_EN;
}

function styleHubSlugs(locale: AppLocale): readonly string[] {
  return locale === "sv" ? STYLE_HUB_SLUGS_SV : STYLE_HUB_SLUGS_EN;
}

function isStyleTagCategory(category: WineCategory): boolean {
  const tags = category.filter.tags ?? [];
  return (
    tags.length > 0 &&
    !category.filter.color?.length &&
    !category.filter.farming?.length &&
    !category.filter.filterGrape &&
    !category.filter.wineRegion
  );
}

function styleTagExploreLinks(category: WineCategory): CategoryExploreLink[] {
  const locale = category.locale;
  const links = styleHubSlugs(locale)
    .filter((slug) => slug !== category.slug)
    .map((slug) => categoryLink(slug, locale));

  links.push({
    href: locale === "sv" ? "/vin" : "/wine",
    label: locale === "sv" ? "Alla naturviner" : "All natural wines",
  });

  links.push(
    locale === "sv"
      ? { href: "/guider/vad-ar-pet-nat", label: "Vad är pet nat? →" }
      : { href: "/guides/what-is-pet-nat", label: "What is pet nat? →" },
  );

  return links;
}

export function isFarmingMethodHub(category: WineCategory): boolean {
  return farmingHubSlugs(category.locale).includes(
    category.slug as (typeof FARMING_HUB_SLUGS_SV)[number],
  );
}

function farmingHubExploreLinks(category: WineCategory): CategoryExploreLink[] {
  const locale = category.locale;
  const hubSlugs = farmingHubSlugs(locale).filter((s) => s !== category.slug);
  const hubLinks = hubSlugs.map((s) => categoryLink(s, locale));
  const colorSlugs = FARMING_HUB_COLOR_SLUGS[category.slug] ?? [];
  const colorLinks = colorSlugs.map((s) => categoryLink(s, locale));
  const links = [...hubLinks, ...colorLinks];

  if (locale === "sv") {
    links.push({
      href: "/guider/vad-ar-naturvin",
      label: "Vad är naturvin? →",
    });
    links.push({
      href: "/vin/orange-naturvin",
      label: "Orange vin →",
    });
  } else {
    links.push({
      href: "/guides/what-is-natural-wine",
      label: "What is natural wine? →",
    });
    links.push({
      href: "/wine/orange-natural-wine",
      label: "Orange wine →",
    });
  }

  return links;
}

/** Indexable-enough regions (≥1 live wine) linked from colour hub pages. */
export async function getColorHubRegionExploreLinks(
  locale: AppLocale,
): Promise<CategoryExploreLink[]> {
  try {
    const counts = await getLiveWineRegionCountsMap();
    return getLinkableWineRegions(counts).map((region) => ({
      href: wineRegionPagePath(region.slug, locale),
      label: wineRegionPageH1(region, locale),
    }));
  } catch {
    return [];
  }
}

export function isColorNaturvinHub(category: WineCategory): boolean {
  return colorHubSlugs(category.locale).includes(
    category.slug as (typeof COLOR_HUB_SLUGS_SV)[number],
  );
}

function categoryLink(slug: string, locale: AppLocale): CategoryExploreLink {
  const cat = categoriesForLocale(locale).find((c) => c.slug === slug);
  return {
    href: cat?.canonical ?? (locale === "sv" ? `/vin/${slug}` : `/wine/${slug}`),
    label: cat?.h1 ?? slug,
  };
}

function siblingGrapeLinks(
  category: WineCategory,
  limit = 4,
): CategoryExploreLink[] {
  const categories = categoriesForLocale(category.locale);
  return categories
    .filter(
      (c) =>
        c.slug !== category.slug &&
        Boolean(c.filter.filterGrape) &&
        !c.filter.color?.length &&
        !c.filter.farming?.length &&
        !c.filter.tags?.length,
    )
    .slice(0, limit)
    .map((c) => ({ href: c.canonical, label: c.h1 }));
}

function grapeHubLinks(category: WineCategory): CategoryExploreLink[] {
  const locale = category.locale;
  const links: CategoryExploreLink[] = [
    {
      href: locale === "sv" ? "/vin" : "/wine",
      label: locale === "sv" ? "Alla naturviner" : "All natural wines",
    },
  ];

  if (RED_GRAPE_SLUGS.has(category.slug)) {
    links.unshift(categoryLink("rott-naturvin", locale));
    if (locale === "en") {
      links[0] = categoryLink("red-natural-wine", locale);
    }
    if (locale === "sv") {
      links.push({
        href: "/guider/vad-ar-naturvin",
        label: "Vad är naturvin? →",
      });
    } else {
      links.push({
        href: "/guides/what-is-natural-wine",
        label: "What Is Natural Wine? →",
      });
    }
  } else if (category.slug === "grenache-blanc") {
    links.unshift(categoryLink("vitt-naturvin", locale));
    if (locale === "en") {
      links[0] = categoryLink("white-natural-wine", locale);
    }
    if (locale === "sv") {
      links.push({
        href: "/guider/vad-ar-naturvin",
        label: "Vad är naturvin? →",
      });
    } else {
      links.push({
        href: "/guides/what-is-natural-wine",
        label: "What Is Natural Wine? →",
      });
    }
  }

  return links;
}


function colorHubExploreLinks(category: WineCategory): CategoryExploreLink[] {
  const locale = category.locale;
  const hubSlugs = colorHubSlugs(locale).filter((s) => s !== category.slug);
  const hubLinks = hubSlugs.map((s) => categoryLink(s, locale));
  const grapeSlugs = COLOR_HUB_GRAPE_SLUGS[category.slug] ?? [];
  const grapeLinks = grapeSlugs.map((s) => categoryLink(s, locale));
  const links = [...hubLinks, ...grapeLinks];

  if (category.slug === "naturvin") {
    links.push({
      href: "/guider/vad-ar-naturvin",
      label: "Vad är naturvin? Den kompletta guiden →",
    });
    links.push({
      href: "/guider/varldens-basta-naturviner",
      label: "Världens 100 bästa naturviner →",
    });
  }

  if (category.slug === "natural-wine") {
    links.push({
      href: "/guides/what-is-natural-wine",
      label: "What is natural wine? The complete guide →",
    });
    links.push({
      href: "/guides/worlds-best-natural-wines",
      label: "The world's 100 best natural wines →",
    });
  }

  if (category.slug === "red-natural-wine") {
    links.push({
      href: "/guides/what-is-natural-wine",
      label: "What Is Natural Wine? →",
    });
    links.push({
      href: "/guides/worlds-best-natural-wine-producers",
      label: "The world's 100 best natural wine producers →",
    });
  }

  if (category.slug === "rott-naturvin") {
    links.push({
      href: "/guider/vad-ar-naturvin",
      label: "Vad är naturvin? →",
    });
    links.push({
      href: "/guider/varldens-basta-naturvinsproducenter",
      label: "Världens 100 bästa naturvinsproducenter →",
    });
  }

  if (category.slug === "white-natural-wine") {
    links.push({
      href: "/guides/what-is-natural-wine",
      label: "What Is Natural Wine? →",
    });
  }

  if (category.slug === "vitt-naturvin") {
    links.push({
      href: "/guider/vad-ar-naturvin",
      label: "Vad är naturvin? →",
    });
  }

  if (category.slug === "rose-natural-wine") {
    links.push({
      href: "/guides/what-is-natural-wine",
      label: "What Is Natural Wine? →",
    });
  }

  if (category.slug === "rose-naturvin") {
    links.push({
      href: "/guider/vad-ar-naturvin",
      label: "Vad är naturvin? →",
    });
  }

  if (category.slug === "orange-naturvin") {
    links.push({
      href: "/guider/vad-ar-orange-vin",
      label: "Vad är orange vin? →",
    });
    links.push({
      href: "/guider/varldens-basta-orange-viner",
      label: "Världens bästa orangeviner →",
    });
    links.push({
      href: "/vin/ekologiskt-vin",
      label: "Ekologiskt vin →",
    });
  }

  if (category.slug === "orange-natural-wine") {
    links.push({
      href: "/guides/what-is-orange-wine",
      label: "What is orange wine? →",
    });
    links.push({
      href: "/guides/worlds-best-orange-wines",
      label: "The world's best orange wines →",
    });
    links.push({
      href: "/wine/organic-wine",
      label: "Organic wine →",
    });
  }

  for (const slug of styleHubSlugs(locale)) {
    links.push(categoryLink(slug, locale));
  }

  return links;
}

const LONG_TAIL_GEO_SLUGS = new Set<string>([]);

function geoLongTailExploreLinks(
  category: WineCategory,
): CategoryExploreLink[] {
  const locale = category.locale;
  const links: CategoryExploreLink[] = [];
  const seen = new Set<string>();

  const push = (slug: string | null) => {
    if (!slug || slug === category.slug || seen.has(slug)) return;
    seen.add(slug);
    links.push(categoryLink(slug, locale));
  };

  const pushHref = (href: string, label: string) => {
    if (seen.has(href)) return;
    seen.add(href);
    links.push({ href, label });
  };

  pushHref(
    locale === "sv" ? "/vin" : "/wine",
    locale === "sv" ? "Alla naturviner" : "All natural wines",
  );

  const color = category.filter.color?.[0];
  if (color === "Red") {
    push(locale === "sv" ? "rott-naturvin" : "red-natural-wine");
  } else if (color === "White") {
    push(locale === "sv" ? "vitt-naturvin" : "white-natural-wine");
  } else if (color === "Orange") {
    push(locale === "sv" ? "orange-naturvin" : "orange-natural-wine");
  } else if (color === "Rose") {
    push(locale === "sv" ? "rose-naturvin" : "rose-natural-wine");
  }

  return links.slice(0, 6);
}

export function isGeoLongTailCategory(category: WineCategory): boolean {
  return LONG_TAIL_GEO_SLUGS.has(category.slug);
}

function legacyRelatedLinks(
  category: WineCategory,
  limit = 4,
): CategoryExploreLink[] {
  const categories = categoriesForLocale(category.locale);
  return categories
    .filter(
      (c) =>
        c.slug !== category.slug &&
        !c.slug.includes("languedoc") &&
        !c.slug.includes("frankrike") &&
        !c.slug.includes("france") &&
        !c.slug.includes("stockholm") &&
        !c.slug.includes("direktimport") &&
        !c.slug.includes("direct-import"),
    )
    .slice(0, limit)
    .map((c) => ({ href: c.canonical, label: c.h1 }));
}

function farmingHubSlug(
  farming: string,
  locale: AppLocale,
): string | null {
  if (farming === "organic_certified") {
    return locale === "sv" ? "ekologiskt-vin" : "organic-wine";
  }
  if (farming === "biodynamic_certified") {
    return locale === "sv" ? "biodynamiskt-vin" : "biodynamic-wine";
  }
  // natural is the shop default (/vin, /wine), not a farming hub page.
  return null;
}

function colorHubSlugForFilter(
  color: string,
  farming: string | undefined,
  locale: AppLocale,
): string | null {
  if (color === "Red" && farming === "natural") {
    return locale === "sv" ? "rott-naturvin" : "red-natural-wine";
  }
  if (color === "White" && farming === "natural") {
    return locale === "sv" ? "vitt-naturvin" : "white-natural-wine";
  }
  if (color === "Orange" && farming === "natural") {
    return locale === "sv" ? "orange-naturvin" : "orange-natural-wine";
  }
  if (color === "Rose" && farming === "natural") {
    return locale === "sv" ? "rose-naturvin" : "rose-natural-wine";
  }
  if (color === "Red") {
    return locale === "sv" ? "rott-naturvin" : "red-natural-wine";
  }
  if (color === "White") {
    return locale === "sv" ? "vitt-naturvin" : "white-natural-wine";
  }
  if (color === "Orange") {
    return locale === "sv" ? "orange-naturvin" : "orange-natural-wine";
  }
  if (color === "Rose") {
    return locale === "sv" ? "rose-naturvin" : "rose-natural-wine";
  }
  if (color === "Red & White") {
    return null;
  }
  if (color === "Red & Orange") {
    return locale === "sv" ? "rod-och-orange-vin" : "red-and-orange-wine";
  }
  return null;
}

function generatedFilterExploreLinks(
  category: WineCategory,
): CategoryExploreLink[] {
  const locale = category.locale;
  const links: CategoryExploreLink[] = [];
  const seen = new Set<string>();

  const push = (slug: string | null) => {
    if (!slug || slug === category.slug || seen.has(slug)) return;
    seen.add(slug);
    links.push(categoryLink(slug, locale));
  };

  const color = category.filter.color?.[0];
  const farming = category.filter.farming?.[0];

  if (
    farming === "natural" &&
    (color === "Red & Orange" || color === "Red & White")
  ) {
    push(locale === "sv" ? "rott-naturvin" : "red-natural-wine");
  }

  if (farming) {
    push(farmingHubSlug(farming, locale));
  }
  if (color) {
    push(colorHubSlugForFilter(color, farming, locale));
  }
  if (color === "Red & Orange" && farming === "natural") {
    push(locale === "sv" ? "orange-naturvin" : "orange-natural-wine");
  }
  if (color === "Red & White" && farming === "natural") {
    push(locale === "sv" ? "vitt-naturvin" : "white-natural-wine");
  }
  if (!farming && color === "Red & White") {
    push(locale === "sv" ? "rott-naturvin" : "red-natural-wine");
    push(locale === "sv" ? "vitt-naturvin" : "white-natural-wine");
  }

  return links.slice(0, 6);
}

export function getCategoryLongDescriptionHeading(
  category: WineCategory,
): string {
  if (category.contentHeading?.trim()) {
    return category.contentHeading.trim();
  }

  if (category.filter.filterGrape) {
    return category.locale === "sv" ? "Om druvsorten" : "About the grape";
  }

  const h1Lower =
    category.h1.charAt(0).toLowerCase() + category.h1.slice(1);
  return category.locale === "sv" ? `Om ${h1Lower}` : `About ${h1Lower}`;
}

function appendUniqueLinks(
  links: CategoryExploreLink[],
  extra: CategoryExploreLink[] | undefined,
): CategoryExploreLink[] {
  if (!extra?.length) return links;
  const seen = new Set(links.map((link) => link.href));
  const merged = [...links];
  for (const link of extra) {
    if (seen.has(link.href)) continue;
    seen.add(link.href);
    merged.push(link);
  }
  return merged;
}

export function getCategoryExploreLinks(
  category: WineCategory,
  extras?: { regionLinks?: CategoryExploreLink[] },
): CategoryExploreLink[] {
  if (isWineRegionShopCategory(category)) {
    return extras?.regionLinks ?? [];
  }

  if (isColorNaturvinHub(category)) {
    return appendUniqueLinks(
      colorHubExploreLinks(category),
      extras?.regionLinks,
    );
  }

  if (isFarmingMethodHub(category)) {
    return farmingHubExploreLinks(category);
  }

  if (isStyleTagCategory(category)) {
    return styleTagExploreLinks(category);
  }

  if (isGrapeOnlyCategory(category)) {
    const seen = new Set<string>();
    const merged = [...grapeHubLinks(category), ...siblingGrapeLinks(category)];
    return merged.filter((link) => {
      if (seen.has(link.href)) return false;
      seen.add(link.href);
      return true;
    });
  }

  if (GENERATED_SHOP_FILTER_SLUGS.has(category.slug)) {
    const filterLinks = generatedFilterExploreLinks(category);
    if (filterLinks.length > 0) return filterLinks;
  }

  if (isGeoLongTailCategory(category)) {
    const geoLinks = geoLongTailExploreLinks(category);
    if (geoLinks.length > 0) return geoLinks;
  }

  return legacyRelatedLinks(category);
}
