import type { SupabaseClient } from "@supabase/supabase-js";

import {
  b2bAvailabilityForWine,
  fetchB2BPalletAssortment,
  type B2BPalletAssortment,
} from "@/lib/b2b-pallet-stock";

export type DirtyWineCartLine = {
  wineId: string;
  quantity: number;
};

export type DirtyWineCartAvailabilityIssue = {
  wineId: string;
  reason: "hidden" | "out_of_stock" | "quantity_exceeds_stock";
  remaining: number;
  requested: number;
};

export function normalizeCartWineId(id: string): string {
  return id.replace(/-default$/, "");
}

/** Pure check against one pallet assortment snapshot. */
export function evaluateDirtyWineCartLines(
  lines: readonly DirtyWineCartLine[],
  assortment: Pick<
    B2BPalletAssortment,
    "stockMap" | "inTransit" | "active"
  >,
): DirtyWineCartAvailabilityIssue[] {
  const issues: DirtyWineCartAvailabilityIssue[] = [];

  for (const line of lines) {
    const wineId = normalizeCartWineId(line.wineId);
    const requested = Math.max(0, Math.floor(line.quantity));
    if (!wineId || requested <= 0) continue;

    const remaining = assortment.stockMap.get(wineId) ?? 0;
    const availability = b2bAvailabilityForWine(wineId, remaining, assortment);

    if (availability === "hidden") {
      issues.push({
        wineId,
        reason: "hidden",
        remaining: 0,
        requested,
      });
      continue;
    }
    if (availability === "out_of_stock") {
      issues.push({
        wineId,
        reason: "out_of_stock",
        remaining: 0,
        requested,
      });
      continue;
    }
    if (requested > remaining) {
      issues.push({
        wineId,
        reason: "quantity_exceeds_stock",
        remaining,
        requested,
      });
    }
  }

  return issues;
}

export async function checkDirtyWineCartLines(
  sb: SupabaseClient,
  lines: readonly DirtyWineCartLine[],
): Promise<DirtyWineCartAvailabilityIssue[]> {
  if (lines.length === 0) return [];
  const assortment = await fetchB2BPalletAssortment(sb);
  return evaluateDirtyWineCartLines(lines, assortment);
}

/** Max quantity that may be set for a wine on Dirty Wine (0 = reject). */
export function dirtyWineMaxOrderableQuantity(
  wineId: string,
  assortment: Pick<
    B2BPalletAssortment,
    "stockMap" | "inTransit" | "active"
  >,
): number {
  const id = normalizeCartWineId(wineId);
  const remaining = assortment.stockMap.get(id) ?? 0;
  const availability = b2bAvailabilityForWine(id, remaining, assortment);
  if (availability === "hidden" || availability === "out_of_stock") return 0;
  return Math.max(0, remaining);
}

export function dirtyWineAvailabilityErrorMessage(
  issue: DirtyWineCartAvailabilityIssue,
): string {
  switch (issue.reason) {
    case "hidden":
      return "This wine is not available on Dirty Wine.";
    case "out_of_stock":
      return "This wine is sold out on Dirty Wine.";
    case "quantity_exceeds_stock":
      return `Only ${issue.remaining} bottle${issue.remaining === 1 ? "" : "s"} left for this wine.`;
  }
}
