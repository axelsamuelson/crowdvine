import { unstable_cache } from "next/cache";

import {
  canonicalizeGrapeToken,
  grapeMatchKey,
  parseGrapeVarietyParts,
} from "@/lib/grape-match";
import {
  FALLBACK_GRAPE_COLORS,
  type GrapeMenuColor,
} from "@/lib/nav/grape-color-fallback";
import { getShopMenuCatalog } from "@/lib/nav/shop-menu-catalog";
import { getCachedShopCollections } from "@/lib/shop/cached-layout-data";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { getCategoryUrlForGrape } from "@/lib/wine-categories";
import type { AppLocale } from "@/lib/i18n/locale";

export type MenuProducerEntry = {
  id: string;
  handle: string;
  title: string;
  region: string | null;
  wineCount: number;
  /** Sort key for A–Ö (prefix Domaine/Château stripped). */
  sortKey: string;
  letter: string;
};

export type MenuGrapeEntry = {
  name: string;
  hrefSv: string;
  hrefEn: string;
  wineCount: number;
  /** red | white | grey | null when unknown — grey/null only under "Alla". */
  color: GrapeMenuColor | null;
  letter: string;
};

export type MenuBDirectory = {
  producers: MenuProducerEntry[];
  grapes: MenuGrapeEntry[];
  regionCount: number;
  hasGrapeColorData: boolean;
};

const PRODUCER_PREFIX =
  /^(Domaine|Château|Champagne)\s+(de la |des |de |du |d')?/i;

function asciiFold(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim();
}

export function producerSortKey(title: string): string {
  return asciiFold(title.replace(PRODUCER_PREFIX, ""));
}

export function letterFromSortKey(sortKey: string): string {
  const ch = sortKey.charAt(0).toUpperCase();
  return /[A-ZÅÄÖ]/i.test(ch) ? ch.toUpperCase() : "#";
}

async function loadDbGrapeColors(): Promise<Map<string, GrapeMenuColor>> {
  const map = new Map<string, GrapeMenuColor>();
  try {
    const sb = getSupabaseAdmin();
    const { data, error } = await sb.from("grape_varieties").select("name, color");
    if (error) {
      // Column may be missing until migration 319 lands — fall soft.
      if (!/color|column/i.test(error.message)) {
        console.warn("[menu-b] grape_varieties", error.message);
      }
      return map;
    }
    for (const row of data ?? []) {
      const name = typeof row.name === "string" ? row.name.trim() : "";
      const color = row.color;
      if (
        name &&
        (color === "red" || color === "white" || color === "grey")
      ) {
        map.set(grapeMatchKey(name), color);
      }
    }
  } catch (error) {
    console.warn("[menu-b] grape colors", error);
  }
  return map;
}

function resolveGrapeColor(
  name: string,
  dbColors: Map<string, GrapeMenuColor>,
): GrapeMenuColor | null {
  const key = grapeMatchKey(name);
  const fromDb = dbColors.get(key);
  if (fromDb) return fromDb;
  return FALLBACK_GRAPE_COLORS[name] ?? null;
}

async function buildMenuBDirectory(): Promise<MenuBDirectory> {
  const [collections, catalog, dbColors] = await Promise.all([
    getCachedShopCollections(),
    getShopMenuCatalog(),
    loadDbGrapeColors(),
  ]);

  const wineCountByProducer = new Map<string, number>();
  const grapeCounts = new Map<string, { name: string; count: number }>();

  for (const wine of catalog?.wines ?? []) {
    if (wine.available_for_sale === false) continue;
    const seen = new Set<string>();
    for (const part of parseGrapeVarietyParts(wine.grape_varieties)) {
      const key = grapeMatchKey(part);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      const title = canonicalizeGrapeToken(part) || part.trim();
      const row = grapeCounts.get(key);
      if (row) row.count += 1;
      else grapeCounts.set(key, { name: title, count: 1 });
    }
  }

  // Producer wine counts: query once (cached with directory).
  try {
    const sb = getSupabaseAdmin();
    const { data, error } = await sb
      .from("wines")
      .select("producer_id, available_for_sale, is_live, producers!inner(is_live)")
      .eq("is_live", true)
      .eq("producers.is_live", true)
      .limit(5000);
    if (!error) {
      for (const row of data ?? []) {
        if (row.available_for_sale === false) continue;
        const pid = String(row.producer_id ?? "");
        if (!pid) continue;
        wineCountByProducer.set(pid, (wineCountByProducer.get(pid) ?? 0) + 1);
      }
    }
  } catch (error) {
    console.warn("[menu-b] producer wine counts", error);
  }

  const producers: MenuProducerEntry[] = collections
    .filter((c) => c.handle !== "wine-boxes")
    .map((c) => {
      const sortKey = producerSortKey(c.title);
      return {
        id: c.id,
        handle: c.handle,
        title: c.title,
        region: c.region ?? null,
        wineCount: wineCountByProducer.get(c.id) ?? 0,
        sortKey,
        letter: letterFromSortKey(sortKey),
      };
    })
    .filter((p) => p.wineCount > 0)
    .sort((a, b) => a.sortKey.localeCompare(b.sortKey, "sv"));

  const grapes: MenuGrapeEntry[] = [...grapeCounts.values()]
    .map((row) => {
      const color = resolveGrapeColor(row.name, dbColors);
      const letter = letterFromSortKey(asciiFold(row.name));
      return {
        name: row.name,
        hrefSv: getCategoryUrlForGrape(row.name, "sv"),
        hrefEn: getCategoryUrlForGrape(row.name, "en"),
        wineCount: row.count,
        color,
        letter,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, "sv"));

  const regions = new Set(
    producers.map((p) => p.region).filter((r): r is string => Boolean(r)),
  );

  const hasGrapeColorData = grapes.some((g) => g.color === "red" || g.color === "white");

  return {
    producers,
    grapes,
    regionCount: regions.size,
    hasGrapeColorData,
  };
}

export const getMenuBDirectory = unstable_cache(
  async (): Promise<MenuBDirectory> => {
    try {
      return await buildMenuBDirectory();
    } catch (error) {
      console.error("[menu-b] directory", error);
      return {
        producers: [],
        grapes: [],
        regionCount: 0,
        hasGrapeColorData: false,
      };
    }
  },
  ["menu-b-directory-v1"],
  { revalidate: 3600 },
);

export function grapeHref(entry: MenuGrapeEntry, locale: AppLocale): string {
  return locale === "en" ? entry.hrefEn : entry.hrefSv;
}
