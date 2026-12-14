/**
 * Pure helpers for the producer-box “Ändra urval” (change selection) sheet.
 * Pricing must match card + checkout: b2cWholeKronorFromOre → directBoxUnitPriceSek.
 */

import { b2cWholeKronorFromOre } from "@/lib/cart/b2c-line-pricing";
import { sumDirectBoxCartMoney } from "@/lib/commerce/direct-box-cart-subtotal";
import {
  DIRECT_BOX_PACK_BOTTLES,
  directBoxUnitPriceSek,
  getDirectBoxPriceMarkupPercent,
} from "@/lib/commerce/direct-box-pricing";
import { PRODUCER_BOX_BOTTLE_COUNT } from "@/lib/producer-boxes/config";

export type ChangeSelectionWineLike = {
  id: string;
  base_price_cents: number;
};

export type ChangeSelectionSlotLike = {
  wineId: string;
  quantity: number;
  priceCents?: number | null;
};

/** Prefill map from box slots (wineId → quantity). */
export function quantitiesFromBoxSlots(
  slots: readonly ChangeSelectionSlotLike[],
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const slot of slots) {
    if (!slot.wineId) continue;
    const qty = Math.max(0, Math.floor(slot.quantity) || 0);
    out[slot.wineId] = (out[slot.wineId] ?? 0) + qty;
  }
  return out;
}

/** Unique wine ids in box slot order (first occurrence wins). */
export function preferredWineIdsFromSlots(
  slots: readonly ChangeSelectionSlotLike[],
): string[] {
  const ids: string[] = [];
  const seen = new Set<string>();
  for (const slot of slots) {
    if (!slot.wineId || seen.has(slot.wineId)) continue;
    seen.add(slot.wineId);
    ids.push(slot.wineId);
  }
  return ids;
}

/**
 * After loadProducerWines: start from zeros for every live wine, then apply
 * box prefill for known ids (unknown prefill ids are ignored).
 */
export function mergePrefillQuantities(
  wineIds: readonly string[],
  prefill: Record<string, number> | null | undefined,
): Record<string, number> {
  const base = Object.fromEntries(wineIds.map((id) => [id, 0]));
  if (!prefill) return base;
  for (const id of wineIds) {
    const q = prefill[id];
    if (q != null && Number.isFinite(q) && q > 0) {
      base[id] = Math.max(0, Math.floor(q));
    }
  }
  return base;
}

/**
 * Box wines first (preferred order), then the rest (producer’s other live wines).
 * Wines missing from `wines` are skipped; extras keep API order.
 */
export function partitionWinesForChangeSelection<T extends { id: string }>(
  wines: readonly T[],
  preferredIds: readonly string[],
): { boxWines: T[]; moreWines: T[] } {
  const byId = new Map(wines.map((w) => [w.id, w]));
  const boxWines: T[] = [];
  const inBox = new Set<string>();
  for (const id of preferredIds) {
    const wine = byId.get(id);
    if (!wine || inBox.has(id)) continue;
    boxWines.push(wine);
    inBox.add(id);
  }
  const moreWines = wines.filter((w) => !inBox.has(w.id));
  return { boxWines, moreWines };
}

/** Direct unit SEK for one catalog wine row (same as card tile). */
export function changeSelectionUnitPriceSek(
  basePriceCents: number,
  markupPercent: number = getDirectBoxPriceMarkupPercent(),
): number {
  const catalogUnitSek = b2cWholeKronorFromOre(Number(basePriceCents) || 0);
  return directBoxUnitPriceSek(catalogUnitSek, markupPercent);
}

/**
 * Sum of Direct bottle prices for current quantities.
 * Same path as sumDirectBoxCartMoney / checkout.
 */
export function sumChangeSelectionBoxPriceSek(
  wines: readonly ChangeSelectionWineLike[],
  quantities: Record<string, number>,
  markupPercent: number = getDirectBoxPriceMarkupPercent(),
): number {
  const lines = wines
    .map((w) => {
      const quantity = Math.max(0, Math.floor(quantities[w.id] ?? 0));
      if (quantity <= 0) return null;
      const catalogUnitSek = b2cWholeKronorFromOre(Number(w.base_price_cents) || 0);
      return {
        quantity,
        cost: { totalAmount: { amount: String(catalogUnitSek * quantity) } },
        merchandise: { id: w.id },
      };
    })
    .filter((line): line is NonNullable<typeof line> => line != null);

  return sumDirectBoxCartMoney(lines, markupPercent).subtotalSek;
}

/** + is blocked when the selection already has 6 bottles. */
export function changeSelectionBlocksPlus(totalSelected: number): boolean {
  return totalSelected >= PRODUCER_BOX_BOTTLE_COUNT;
}

export function changeSelectionRemaining(totalSelected: number): number {
  return Math.max(0, PRODUCER_BOX_BOTTLE_COUNT - totalSelected);
}

export function changeSelectionIsComplete(totalSelected: number): boolean {
  return totalSelected === PRODUCER_BOX_BOTTLE_COUNT;
}

/** Shared sheet footer gate for Ändra urval + PDP blandlåda. */
export function mixedCaseSheetCtaEnabled(totalSelected: number): boolean {
  return changeSelectionIsComplete(totalSelected);
}

/**
 * Shared disabled/enabled CTA copy shape for Ändra urval + PDP blandlåda.
 * - 0 selected → "Välj 6 flaskor" / "Choose 6 bottles"
 * - 1–5 → "Välj {6−n} flaskor till" / "Choose {n} more bottles"
 * - 6 → add-with-price (caller formats the sum)
 */
export type MixedCaseSheetCtaCopy =
  | { kind: "select_six" }
  | { kind: "select_more"; n: number }
  | { kind: "add_with_price" };

export function mixedCaseSheetCtaCopy(
  totalSelected: number,
): MixedCaseSheetCtaCopy {
  if (changeSelectionIsComplete(totalSelected)) {
    return { kind: "add_with_price" };
  }
  if (totalSelected <= 0) {
    return { kind: "select_six" };
  }
  return {
    kind: "select_more",
    n: changeSelectionRemaining(totalSelected),
  };
}

/** Header price line only at 6/6; nothing under “n/6 flaskor valda” when incomplete. */
export function mixedCaseSheetShowsPriceLine(totalSelected: number): boolean {
  return changeSelectionIsComplete(totalSelected);
}

export { DIRECT_BOX_PACK_BOTTLES, PRODUCER_BOX_BOTTLE_COUNT };
