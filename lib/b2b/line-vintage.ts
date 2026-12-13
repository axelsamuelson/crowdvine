import type { SupabaseClient } from "@supabase/supabase-js";

type VintageRow = {
  wine_id?: string;
  vintage?: string | null;
  quantity?: number | null;
  quantity_sold?: number | null;
  wines?: { vintage?: string | null } | { vintage?: string | null }[] | null;
  b2b_pallet_shipments?: {
    is_active?: boolean | null;
    delivered_at?: string | null;
    shipped_at?: string | null;
  } | null;
};

function one<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

function text(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Vintage to print for a bottle taken from stock: the oldest active pallet
 * line that still has bottles (delivered_at, then shipped_at), else the wine's
 * own vintage.
 */
export async function loadFifoVintages(
  sb: SupabaseClient,
  wineIds: string[],
): Promise<Map<string, string | null>> {
  const ids = [...new Set(wineIds.filter((id) => id.length > 0))];
  const out = new Map<string, string | null>();
  if (ids.length === 0) return out;

  const { data, error } = await sb
    .from("b2b_pallet_shipment_items")
    .select(
      "wine_id, vintage, quantity, quantity_sold, wines(vintage), b2b_pallet_shipments!inner(is_active, delivered_at, shipped_at)",
    )
    .in("wine_id", ids)
    .eq("b2b_pallet_shipments.is_active", true);
  if (error) return out;

  const rows = (Array.isArray(data) ? data : []) as VintageRow[];
  const ranked = [...rows].sort((a, b) => {
    const aShip = one(a.b2b_pallet_shipments);
    const bShip = one(b.b2b_pallet_shipments);
    const aDelivered = aShip?.delivered_at ?? "";
    const bDelivered = bShip?.delivered_at ?? "";
    if (aDelivered !== bDelivered) {
      if (!aDelivered) return 1;
      if (!bDelivered) return -1;
      return aDelivered < bDelivered ? -1 : 1;
    }
    const aShipped = aShip?.shipped_at ?? "";
    const bShipped = bShip?.shipped_at ?? "";
    if (aShipped !== bShipped) {
      if (!aShipped) return 1;
      if (!bShipped) return -1;
      return aShipped < bShipped ? -1 : 1;
    }
    return 0;
  });

  const fallback = new Map<string, string | null>();
  for (const row of ranked) {
    const wineId = row.wine_id;
    if (!wineId) continue;
    const vintage = text(row.vintage) ?? text(one(row.wines)?.vintage);
    if (!fallback.has(wineId)) fallback.set(wineId, vintage);
    const remaining = Math.max(0, (row.quantity ?? 0) - (row.quantity_sold ?? 0));
    if (remaining > 0 && !out.has(wineId)) out.set(wineId, vintage);
  }
  for (const [wineId, vintage] of fallback) {
    if (!out.has(wineId)) out.set(wineId, vintage);
  }
  return out;
}
