import type { SupabaseClient } from "@supabase/supabase-js";
import {
  aggregateB2BPalletStockWithFullPalletTotals,
  B2B_PALLET_ITEM_STOCK_SELECT,
  type B2BPalletShipmentItemRow,
} from "@/lib/b2b-pallet-stock";
import { calculateRoundedB2BPriceExclVat } from "@/lib/price-breakdown";
import { getAppUrl, getInternalFetchHeaders } from "@/lib/app-url";

/**
 * Single B2B price the shop and MCP both use.
 *
 *   costInSek = cost_amount × FX + alcohol_tax_cents/100 + shipping_per_bottle_sek
 *   price_ex_vat = costInSek / (1 − b2b_margin_percentage/100)
 *   shown price = Math.round(price_ex_vat)   // whole SEK, exkl. moms
 *
 * `wines.b2b_price_cents` is a snapshot written when the margin or price is
 * saved. The shop does not read it. Live FX (fallback: wines.exchange_rate)
 * and freight from active pallets are inputs, so the displayed price stays
 * one formula.
 */
export function resolveB2bPriceExclVatSek(
  costAmount: number,
  exchangeRate: number,
  alcoholTaxCents: number,
  b2bMarginPercentage: number,
  shippingPerBottleSek = 0,
): number {
  return calculateRoundedB2BPriceExclVat(
    costAmount,
    exchangeRate,
    alcoholTaxCents,
    b2bMarginPercentage,
    shippingPerBottleSek,
  );
}

/** Purchase cost in SEK (cost × FX), excluding alcohol tax and freight. */
export function b2bPurchaseCostSek(costAmount: number, exchangeRate: number): number {
  if (!(costAmount > 0) || !Number.isFinite(exchangeRate) || exchangeRate <= 0) return 0;
  return Math.round(costAmount * exchangeRate * 100) / 100;
}

/**
 * Margin that makes the shared formula round to `targetSek`.
 * Returns null when no margin in [0, 100) reproduces the target.
 */
export function marginForB2bTargetPrice(
  costAmount: number,
  exchangeRate: number,
  alcoholTaxCents: number,
  shippingPerBottleSek: number,
  targetSek: number,
): number | null {
  if (!Number.isFinite(targetSek) || targetSek <= 0) return null;
  const costBase =
    costAmount * exchangeRate + alcoholTaxCents / 100 + shippingPerBottleSek;
  if (!Number.isFinite(costBase) || costBase <= 0 || targetSek < costBase) return null;
  const raw = 100 * (1 - costBase / targetSek);
  const start = Math.round(raw * 100) / 100;
  for (let step = 0; step <= 200; step += 1) {
    const candidates = step === 0 ? [start] : [start + step * 0.01, start - step * 0.01];
    for (const candidate of candidates) {
      const margin = Math.round(candidate * 100) / 100;
      if (margin < 0 || margin >= 100) continue;
      const price = resolveB2bPriceExclVatSek(
        costAmount,
        exchangeRate,
        alcoholTaxCents,
        margin,
        shippingPerBottleSek,
      );
      if (price === Math.round(targetSek)) return margin;
    }
  }
  return null;
}

export function resolveB2bExchangeRate(
  currency: string | null | undefined,
  storedRate: number | null | undefined,
  liveRate: number | null | undefined,
): number {
  const code = (currency || "EUR").toUpperCase();
  if (code === "SEK") return 1;
  if (liveRate != null && Number.isFinite(liveRate) && liveRate > 0) return liveRate;
  if (storedRate != null && Number.isFinite(storedRate) && storedRate > 0) return storedRate;
  return 1;
}

/** Same live-rate fetch the shop uses, including a non-fallback API rate. */
export async function fetchShopExchangeRates(
  currencies: string[],
): Promise<Record<string, number>> {
  const map: Record<string, number> = { SEK: 1 };
  const toFetch = [...new Set(currencies.filter((c) => c && c !== "SEK"))];
  if (toFetch.length === 0) return map;
  const base = getAppUrl();
  const headers = getInternalFetchHeaders();
  await Promise.all(
    toFetch.map(async (currency) => {
      try {
        const res = await fetch(
          `${base}/api/exchange-rates?from=${currency}&to=SEK`,
          { cache: "no-store", headers },
        );
        const data = res.ok ? await res.json() : null;
        const rate = Number(data?.rate);
        if (Number.isFinite(rate) && rate > 0) map[currency] = rate;
      } catch {
        /* stored wines.exchange_rate is the fallback */
      }
    }),
  );
  return map;
}

export type B2bCommercialFields = {
  b2b_price_sek: number | null;
  b2b_cost_sek: number | null;
  b2b_margin_percentage: number | null;
  b2b_stock_bottles: number;
};

type WineCostRow = {
  id: string;
  cost_amount: number | null;
  cost_currency: string | null;
  exchange_rate: number | null;
  alcohol_tax_cents: number | null;
  b2b_margin_percentage: number | null;
};

export async function loadB2bCommercialFields(
  sb: SupabaseClient,
  wineIds: string[],
): Promise<Map<string, B2bCommercialFields>> {
  const ids = [...new Set(wineIds.filter((id) => id.length > 0))];
  const out = new Map<string, B2bCommercialFields>();
  if (ids.length === 0) return out;

  const { data: wineRows, error } = await sb
    .from("wines")
    .select(
      "id, cost_amount, cost_currency, exchange_rate, alcohol_tax_cents, b2b_margin_percentage",
    )
    .in("id", ids);
  if (error) throw new Error(error.message);

  const wines = (Array.isArray(wineRows) ? wineRows : []) as WineCostRow[];
  const currencies = wines.map((wine) => String(wine.cost_currency || "EUR").toUpperCase());
  const [rateMap, shipping] = await Promise.all([
    fetchShopExchangeRates(currencies),
    loadShippingAndStock(sb, ids),
  ]);

  for (const wine of wines) {
    const currency = String(wine.cost_currency || "EUR").toUpperCase();
    const rate = resolveB2bExchangeRate(
      currency,
      wine.exchange_rate,
      rateMap[currency],
    );
    const margin =
      wine.b2b_margin_percentage == null ? null : Number(wine.b2b_margin_percentage);
    const costAmount = Number(wine.cost_amount ?? 0);
    const shippingPerBottle = shipping.shippingMap.get(wine.id) ?? 0;
    const price =
      margin != null && margin >= 0 && margin < 100 && costAmount > 0
        ? resolveB2bPriceExclVatSek(
            costAmount,
            rate,
            wine.alcohol_tax_cents ?? 0,
            margin,
            shippingPerBottle,
          )
        : null;
    out.set(wine.id, {
      b2b_price_sek: price != null && price > 0 ? price : null,
      b2b_cost_sek: costAmount > 0 ? b2bPurchaseCostSek(costAmount, rate) : null,
      b2b_margin_percentage: margin,
      b2b_stock_bottles: shipping.stockMap.get(wine.id) ?? 0,
    });
  }
  return out;
}

async function loadShippingAndStock(sb: SupabaseClient, wineIds: string[]) {
  const { data, error } = await sb
    .from("b2b_pallet_shipment_items")
    .select(B2B_PALLET_ITEM_STOCK_SELECT)
    .in("wine_id", wineIds)
    .eq("b2b_pallet_shipments.is_active", true);
  if (error) {
    return {
      stockMap: new Map<string, number>(),
      shippingMap: new Map<string, number>(),
    };
  }
  return aggregateB2BPalletStockWithFullPalletTotals(
    sb,
    (data ?? []) as B2BPalletShipmentItemRow[],
    { sellableOnly: true },
  );
}

/**
 * Persist a B2B price or margin. The stored margin is what the shared formula
 * reads. Setting `b2b_price_sek` solves the margin so the formula rounds to
 * that price with the current FX, tax and pallet freight. When both are sent,
 * the price wins.
 */
export async function b2bCommercialDbPatch(
  sb: SupabaseClient,
  wineId: string,
  input: { b2b_price_sek?: number; b2b_margin_percentage?: number },
): Promise<Record<string, unknown>> {
  const priceSet = input.b2b_price_sek !== undefined;
  const marginSet = input.b2b_margin_percentage !== undefined;
  if (!priceSet && !marginSet) return {};

  const { data, error } = await sb
    .from("wines")
    .select(
      "id, cost_amount, cost_currency, exchange_rate, alcohol_tax_cents, b2b_margin_percentage",
    )
    .eq("id", wineId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Wine not found");
  const wine = data as WineCostRow;
  const currency = String(wine.cost_currency || "EUR").toUpperCase();
  const rateMap = await fetchShopExchangeRates([currency]);
  const rate = resolveB2bExchangeRate(currency, wine.exchange_rate, rateMap[currency]);
  const costAmount = Number(wine.cost_amount ?? 0);
  if (!(costAmount > 0)) {
    throw new Error("Vinet saknar inköpspris, så B2B-priset kan inte räknas ut");
  }
  const shipping = await loadShippingAndStock(sb, [wineId]);
  const shippingPerBottle = shipping.shippingMap.get(wineId) ?? 0;
  const alcoholTax = wine.alcohol_tax_cents ?? 0;

  let margin: number;
  if (priceSet) {
    const target = Number(input.b2b_price_sek);
    const solved = marginForB2bTargetPrice(
      costAmount,
      rate,
      alcoholTax,
      shippingPerBottle,
      target,
    );
    if (solved == null) {
      throw new Error("B2B-priset kan inte nås med aktuell kostnad, skatt och frakt");
    }
    margin = solved;
  } else {
    margin = Number(input.b2b_margin_percentage);
    if (!Number.isFinite(margin) || margin < 0 || margin >= 100) {
      throw new Error("B2B-marginalen måste vara minst 0 och under 100");
    }
  }

  const price = resolveB2bPriceExclVatSek(
    costAmount,
    rate,
    alcoholTax,
    margin,
    shippingPerBottle,
  );
  return {
    b2b_margin_percentage: margin,
    b2b_price_cents: price > 0 ? price * 100 : null,
    b2b_cost_sek: b2bPurchaseCostSek(costAmount, rate),
  };
}
