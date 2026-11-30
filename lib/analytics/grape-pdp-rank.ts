import {
  canonicalizeGrapeToken,
  grapeMatchKey,
  parseGrapeVarietyParts,
} from "@/lib/grape-match";
import {
  POPULAR_MENU_LIMIT,
  rankByPdpViews,
  type PdpViewStats,
} from "@/lib/analytics/producer-ctr";

export type GrapeRankWine = {
  id: string;
  grape_varieties: string | null | undefined;
  /** When false, the wine does not contribute grapes to the ranking. */
  available_for_sale?: boolean | null;
};

export type WinePdpViewStats = {
  pdpViews: number;
  uniqueVisitors?: number;
};

export type RankedGrape = {
  id: string;
  title: string;
  clicks: number;
  uniqueVisitors: number;
};

/**
 * Sum PDP views (and unique visitors) per exact grape name for live sellable wines.
 * Exact match via {@link grapeMatchKey} — Grenache does not include Grenache Blanc.
 * A wine with several grapes contributes its full PDP count to each grape.
 */
export function aggregateGrapePdpViews(
  wines: readonly GrapeRankWine[],
  viewsByWineId: Map<string, WinePdpViewStats>,
): Map<string, PdpViewStats & { title: string }> {
  const byKey = new Map<
    string,
    { title: string; clicks: number; uniqueVisitors: number }
  >();

  for (const wine of wines) {
    if (wine.available_for_sale === false) continue;
    const parts = parseGrapeVarietyParts(wine.grape_varieties);
    if (parts.length === 0) continue;

    const stats = viewsByWineId.get(wine.id);
    const clicks = stats?.pdpViews ?? 0;
    const uniqueVisitors = stats?.uniqueVisitors ?? 0;

    const seenKeys = new Set<string>();
    for (const part of parts) {
      const key = grapeMatchKey(part);
      if (!key || seenKeys.has(key)) continue;
      seenKeys.add(key);
      const title = canonicalizeGrapeToken(part) || part.trim();
      const row = byKey.get(key);
      if (row) {
        row.clicks += clicks;
        row.uniqueVisitors += uniqueVisitors;
      } else {
        byKey.set(key, { title, clicks, uniqueVisitors });
      }
    }
  }

  return byKey;
}

/**
 * Top grapes by PDP views among wines that are sellable.
 * Only grapes that appear on at least one sellable wine are included
 * (even when they have zero PDP views — those sort last by title).
 */
export function pickPopularGrapes(
  wines: readonly GrapeRankWine[],
  viewsByWineId: Map<string, WinePdpViewStats>,
  limit = POPULAR_MENU_LIMIT,
): RankedGrape[] {
  const aggregated = aggregateGrapePdpViews(wines, viewsByWineId);
  const items: Array<{ id: string; title: string }> = [];
  const viewsById = new Map<string, PdpViewStats>();

  for (const [key, row] of aggregated) {
    items.push({ id: key, title: row.title });
    // Include zero-view grapes in the map so they are not treated as "no data"
    // relative to each other — all sellable grapes share the same pool.
    viewsById.set(key, {
      clicks: row.clicks,
      uniqueVisitors: row.uniqueVisitors,
    });
  }

  return rankByPdpViews(items, viewsById, limit).map((item) => {
    const stats = viewsById.get(item.id)!;
    return {
      id: item.id,
      title: item.title,
      clicks: stats.clicks,
      uniqueVisitors: stats.uniqueVisitors,
    };
  });
}
