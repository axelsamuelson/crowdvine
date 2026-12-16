import { grapeMatchKey } from "@/lib/grape-match";
import { getMenuBDirectory, type MenuGrapeEntry } from "@/lib/nav/menu-b-directory";
import { WINE_REGION_INDEX_MIN_LIVE } from "@/lib/wine-regions";

/**
 * Grape pages follow the same rule as region pages (Axel 2026-12-15): with fewer
 * than this many live wines a grape page is thin, so it is noindex,follow, left
 * out of the sitemap, the menu and the grape index, and has no hreflang. It flips
 * back automatically when the assortment reaches the threshold.
 */
export const GRAPE_INDEX_MIN_LIVE = WINE_REGION_INDEX_MIN_LIVE;

export function isGrapeEntryIndexable(entry: Pick<MenuGrapeEntry, "wineCount">): boolean {
  return entry.wineCount >= GRAPE_INDEX_MIN_LIVE;
}

/** Live wine count per grape match key, from the cached menu directory. */
export async function getGrapeLiveCounts(): Promise<Map<string, number>> {
  const directory = await getMenuBDirectory();
  const counts = new Map<string, number>();
  for (const grape of directory.grapes) {
    const key = grapeMatchKey(grape.name);
    if (key) counts.set(key, Math.max(counts.get(key) ?? 0, grape.wineCount));
  }
  return counts;
}

export function grapeCountFor(counts: Map<string, number>, grapeName: string): number {
  return counts.get(grapeMatchKey(grapeName)) ?? 0;
}

/** True when a grape page should be noindex,follow. Fails closed (thin) on errors. */
export async function isGrapeBelowIndexMinimum(grapeName: string): Promise<boolean> {
  try {
    const counts = await getGrapeLiveCounts();
    return grapeCountFor(counts, grapeName) < GRAPE_INDEX_MIN_LIVE;
  } catch {
    return true;
  }
}

/** Grapes whose pages are indexable, sorted by name (sv collation). */
export async function getIndexableGrapes(): Promise<MenuGrapeEntry[]> {
  const directory = await getMenuBDirectory();
  return directory.grapes
    .filter(isGrapeEntryIndexable)
    .sort((a, b) => a.name.localeCompare(b.name, "sv"));
}
