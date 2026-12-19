import type { AppLocale } from "@/lib/i18n/locale";
import {
  producerShopPathFromName,
  shopPathForLocale,
} from "@/lib/i18n/localized-routes";
import { producersDirectoryPathForLocale } from "@/lib/i18n/producers-directory";
import { fetchB2BPalletAssortment } from "@/lib/b2b-pallet-stock";
import { producerDisplayName } from "@/lib/producer-display-name";
import type { MegaMenuColumn } from "@/lib/nav/shop-mega-menu";
import {
  wineMatchesMenuFilter,
  type ShopMenuWine,
} from "@/lib/nav/shop-menu-catalog";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { getWineCategoryEn, getWineCategorySv } from "@/lib/wine-categories";

export type DirtyWineMenuLink = {
  label: string;
  href: string;
  count: number;
};

export type DirtyWineMenu = {
  total: number;
  inStock: number;
  colours: DirtyWineMenuLink[];
  producers: DirtyWineMenuLink[];
};

/** Desktop producer column shows every name until this count, then a directory link. */
export const DIRTY_WINE_PRODUCER_MENU_CAP = 16;

/** Shop query that lists only wines with remaining bottles. */
export const DIRTY_WINE_IN_STOCK_PARAM = "lager";

const COLOUR_ENTRIES: Record<
  AppLocale,
  readonly { slug: string; label: string }[]
> = {
  sv: [
    { slug: "rott-naturvin", label: "Rött" },
    { slug: "vitt-naturvin", label: "Vitt" },
    { slug: "orange-naturvin", label: "Orange" },
    { slug: "rose-naturvin", label: "Rosé" },
  ],
  en: [
    { slug: "red-natural-wine", label: "Red" },
    { slug: "white-natural-wine", label: "White" },
    { slug: "orange-natural-wine", label: "Orange" },
    { slug: "rose-natural-wine", label: "Rosé" },
  ],
};

const COPY = {
  sv: {
    all: "Alla viner",
    inStock: "I lager",
    type: "Typ",
    producers: "Producenter",
    allProducers: "Alla producenter",
  },
  en: {
    all: "All wines",
    inStock: "In stock",
    type: "Type",
    producers: "Producers",
    allProducers: "All producers",
  },
} as const;

type AssortmentWine = ShopMenuWine & {
  producerName: string;
  producerDisplayName: string | null;
};

export function emptyDirtyWineMenu(): DirtyWineMenu {
  return { total: 0, inStock: 0, colours: [], producers: [] };
}

export function dirtyWineInStockHref(locale: AppLocale): string {
  return `${shopPathForLocale(locale)}?${DIRTY_WINE_IN_STOCK_PARAM}=1`;
}

export function dirtyWineMenuLabel(label: string, count: number): string {
  return `${label} (${count})`;
}

function colourCategory(locale: AppLocale, slug: string) {
  return locale === "sv" ? getWineCategorySv(slug) : getWineCategoryEn(slug);
}

function readProducer(value: unknown): {
  name: string;
  display_name: string | null;
} | null {
  const source = Array.isArray(value) ? value[0] : value;
  if (typeof source !== "object" || source === null) return null;
  const name =
    "name" in source && typeof source.name === "string" ? source.name.trim() : "";
  if (!name) return null;
  const display =
    "display_name" in source && typeof source.display_name === "string"
      ? source.display_name
      : null;
  return { name, display_name: display };
}

function asTags(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  return value.filter((tag): tag is string => typeof tag === "string");
}

function toAssortmentWine(row: Record<string, unknown>): AssortmentWine | null {
  const id = typeof row.id === "string" ? row.id : "";
  const producer = readProducer(row.producers);
  if (!id || !producer) return null;
  return {
    id,
    color: typeof row.color === "string" ? row.color : null,
    grape_varieties:
      typeof row.grape_varieties === "string" ? row.grape_varieties : null,
    tags: asTags(row.tags),
    region: typeof row.region === "string" ? row.region : null,
    available_for_sale: row.available_for_sale !== false,
    producerName: producer.name,
    producerDisplayName: producer.display_name,
  };
}

async function fetchAssortmentWines(
  wineIds: readonly string[],
): Promise<AssortmentWine[]> {
  if (wineIds.length === 0) return [];
  const sb = getSupabaseAdmin();
  const select =
    "id, color, grape_varieties, tags, region, available_for_sale, producers!inner(name, display_name, is_live)";
  type WineQueryResult = {
    data: Record<string, unknown>[] | null;
    error: { message?: string } | null;
  };
  let result = (await sb
    .from("wines")
    .select(select)
    .eq("is_live", true)
    .eq("producers.is_live", true)
    .in("id", [...wineIds])) as WineQueryResult;

  if (result.error && /display_name|is_live/i.test(result.error.message ?? "")) {
    result = (await sb
      .from("wines")
      .select(
        "id, color, grape_varieties, tags, region, available_for_sale, producers!inner(name, display_name)",
      )
      .eq("is_live", true)
      .in("id", [...wineIds])) as WineQueryResult;
  }

  if (result.error) {
    throw new Error(
      `Failed to load Dirty Wine menu wines: ${result.error.message ?? "unknown error"}`,
    );
  }

  const allowed = new Set(wineIds);
  const wines: AssortmentWine[] = [];
  for (const row of result.data ?? []) {
    const wine = toAssortmentWine(row as Record<string, unknown>);
    if (wine && allowed.has(wine.id)) wines.push(wine);
  }
  return wines;
}

/**
 * Live Dirty Wine menu. Counts use the same colour filters as the shop
 * collection pages, and only wines on the current pallet assortment.
 * Not cached — callers must send `Cache-Control: no-store`.
 */
export async function getDirtyWineMenu(
  locale: AppLocale,
): Promise<DirtyWineMenu> {
  const sb = getSupabaseAdmin();
  const assortment = await fetchB2BPalletAssortment(sb);
  const wines = await fetchAssortmentWines(assortment.wineIds);
  if (wines.length === 0) return emptyDirtyWineMenu();

  let inStock = 0;
  for (const wine of wines) {
    if ((assortment.stockMap.get(wine.id) ?? 0) > 0) inStock += 1;
  }

  const colours: DirtyWineMenuLink[] = [];
  for (const entry of COLOUR_ENTRIES[locale]) {
    const category = colourCategory(locale, entry.slug);
    if (!category) continue;
    const count = wines.filter((wine) =>
      wineMatchesMenuFilter(wine, category.filter),
    ).length;
    if (count < 1) continue;
    colours.push({
      label: entry.label,
      href: category.canonical,
      count,
    });
  }

  const byProducer = new Map<
    string,
    { label: string; href: string; count: number }
  >();
  for (const wine of wines) {
    const href = producerShopPathFromName(wine.producerName, locale);
    const label = producerDisplayName({
      name: wine.producerName,
      display_name: wine.producerDisplayName,
    });
    if (!label || !href) continue;
    const current = byProducer.get(href);
    if (current) {
      current.count += 1;
    } else {
      byProducer.set(href, { label, href, count: 1 });
    }
  }

  const producers = [...byProducer.values()]
    .filter((producer) => producer.count >= 1)
    .sort((a, b) => a.label.localeCompare(b.label, "sv"));

  return {
    total: wines.length,
    inStock,
    colours,
    producers,
  };
}

/** Desktop Sortiment columns. Producers cap at 16; mobile lists every producer. */
export function dirtyWineMenuColumns(
  menu: DirtyWineMenu,
  locale: AppLocale,
): MegaMenuColumn[] {
  const copy = COPY[locale];
  const shop = shopPathForLocale(locale);
  const typeLinks: { href: string; label: string }[] = [];
  if (menu.total >= 1) {
    typeLinks.push({
      href: shop,
      label: dirtyWineMenuLabel(copy.all, menu.total),
    });
  }
  if (menu.inStock >= 1) {
    typeLinks.push({
      href: dirtyWineInStockHref(locale),
      label: dirtyWineMenuLabel(copy.inStock, menu.inStock),
    });
  }
  for (const colour of menu.colours) {
    if (colour.count < 1) continue;
    typeLinks.push({
      href: colour.href,
      label: dirtyWineMenuLabel(colour.label, colour.count),
    });
  }

  const capped =
    menu.producers.length > DIRTY_WINE_PRODUCER_MENU_CAP
      ? menu.producers.slice(0, DIRTY_WINE_PRODUCER_MENU_CAP)
      : menu.producers;
  const producerLinks = capped.map((producer) => ({
    href: producer.href,
    label: dirtyWineMenuLabel(producer.label, producer.count),
  }));
  if (menu.producers.length > DIRTY_WINE_PRODUCER_MENU_CAP) {
    producerLinks.push({
      href: producersDirectoryPathForLocale(locale),
      label: copy.allProducers,
    });
  }

  const columns: MegaMenuColumn[] = [];
  if (typeLinks.length > 0) {
    columns.push({ id: "colour", heading: copy.type, links: typeLinks });
  }
  if (producerLinks.length > 0) {
    columns.push({
      id: "producers",
      heading: copy.producers,
      links: producerLinks,
    });
  }
  return columns;
}
