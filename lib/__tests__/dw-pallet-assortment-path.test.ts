import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  DW_ASSORTMENT_IDS,
  EXPECTED_DW_STATUS,
  FIXTURE_WINES,
  presenceSelectRows,
  stockSelectRowsForActivePallets,
} from "@/lib/__tests__/fixtures/dw-pallet-assortment";
import { filterB2BAssortment } from "@/lib/crowdvine/b2b-assortment-filter";
import {
  fetchB2BWineAvailability,
  fetchResolvedSellableB2BStock,
  type B2BWineAvailability,
} from "@/lib/b2b-pallet-stock";

/**
 * Chainable PostgREST mock that serves fixture pallet rows for the queries
 * used by fetchResolvedSellableB2BStock / fetchB2BWineAvailability — the same
 * pipeline fetchProductsData runs for Dirty Wine /vin and home featured lists.
 */
function createFixtureSupabase() {
  const activeStockRows = stockSelectRowsForActivePallets();
  const presenceRows = presenceSelectRows();

  type Filters = {
    wineIds?: string[];
    activeOnly?: boolean;
    statuses?: string[];
  };

  const from = (table: string) => {
    const state: Filters = {};
    const api: Record<string, unknown> = {};

    const run = async () => {
      if (table === "wines") {
        const ids = state.wineIds ?? FIXTURE_WINES.map((w) => w.id);
        return {
          data: ids.map((id) => ({ id, b2b_stock: null })),
          error: null,
        };
      }

      if (table === "b2b_pallet_shipment_items") {
        if (state.activeOnly) {
          const ids = new Set(state.wineIds ?? []);
          return {
            data: activeStockRows.filter((row) => ids.has(row.wine_id)),
            error: null,
          };
        }
        if (state.statuses?.length) {
          const ids = new Set(state.wineIds ?? []);
          const allowed = new Set(state.statuses);
          return {
            data: presenceRows.filter(
              (row) =>
                ids.has(row.wine_id) &&
                allowed.has(row.b2b_pallet_shipments.status),
            ),
            error: null,
          };
        }
        return { data: [], error: null };
      }

      return { data: [], error: null };
    };

    api.select = () => api;
    api.in = (column: string, values: string[]) => {
      if (column === "wine_id" || column === "id") {
        state.wineIds = values;
      }
      if (column === "b2b_pallet_shipments.status") {
        state.statuses = values;
      }
      return api;
    };
    api.eq = (column: string, value: unknown) => {
      if (column === "b2b_pallet_shipments.is_active" && value === true) {
        state.activeOnly = true;
      }
      return api;
    };
    api.then = (
      resolvePromise: (value: unknown) => unknown,
      reject?: (reason: unknown) => unknown,
    ) => Promise.resolve(run()).then(resolvePromise, reject);

    return api;
  };

  return { from } as unknown as import("@supabase/supabase-js").SupabaseClient;
}

/** Mirrors products-data: pallet stock → availability → assortment filter. */
async function resolveDwAssortment(wineIds: readonly string[]) {
  const sb = createFixtureSupabase();
  const stock = await fetchResolvedSellableB2BStock(sb, wineIds);
  const availability = await fetchB2BWineAvailability(sb, wineIds, stock);
  const products = wineIds.map((id) => {
    const wine = FIXTURE_WINES.find((w) => w.id === id)!;
    return {
      id,
      handle: wine.handle,
      b2bAvailability: availability.get(id) as B2BWineAvailability | undefined,
      b2bStock: stock.get(id) ?? null,
    };
  });
  return {
    stock,
    availability,
    /** Dirty Wine /vin + home featured products path */
    visible: filterB2BAssortment(products, true),
    /** PACT path — filter off */
    allUnfiltered: filterB2BAssortment(products, false),
  };
}

describe("Dirty Wine assortment data path (home + /vin)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("DW path: exactly the 7 pallet wines with in_stock / out_of_stock / incoming", async () => {
    const catalogIds = FIXTURE_WINES.map((w) => w.id);
    const { visible, availability, stock } = await resolveDwAssortment(catalogIds);

    expect(visible.map((p) => p.id).sort()).toEqual([...DW_ASSORTMENT_IDS].sort());
    expect(visible).toHaveLength(7);

    for (const product of visible) {
      expect(product.b2bAvailability).toBe(EXPECTED_DW_STATUS[product.id]);
    }

    // In-stock wines have positive pallet remaining; sold-out are 0 on active pallet.
    expect(stock.get("wine-in-1")).toBeGreaterThan(0);
    expect(stock.get("wine-out-1")).toBe(0);
    expect(stock.get("wine-incoming-1") ?? 0).toBe(0);

    expect(availability.get("wine-hidden-1")).toBe("hidden");
    expect(availability.get("wine-hidden-2")).toBe("hidden");

    expect(visible.filter((p) => p.b2bAvailability === "in_stock")).toHaveLength(4);
    expect(visible.filter((p) => p.b2bAvailability === "out_of_stock")).toHaveLength(2);
    expect(visible.filter((p) => p.b2bAvailability === "incoming")).toHaveLength(1);
  });

  it("PACT path: assortment filter off — outside wines stay visible", async () => {
    const catalogIds = FIXTURE_WINES.map((w) => w.id);
    const { allUnfiltered } = await resolveDwAssortment(catalogIds);

    expect(allUnfiltered).toHaveLength(FIXTURE_WINES.length);
    expect(allUnfiltered.map((p) => p.handle)).toContain("outside-one");
    expect(allUnfiltered.map((p) => p.handle)).toContain("outside-two");
  });

  it("DW page entrypoints wire isB2BSite into the shared product fetch", () => {
    const homeSrc = readFileSync(
      resolve(process.cwd(), "lib/home/render-home-page.tsx"),
      "utf8",
    );
    const productListSrc = readFileSync(
      resolve(process.cwd(), "app/vin/components/product-list.tsx"),
      "utf8",
    );
    const dwHomeSrc = readFileSync(
      resolve(process.cwd(), "app/dw/page.tsx"),
      "utf8",
    );
    const dwVinSrc = readFileSync(
      resolve(process.cwd(), "app/dw/vin/page.tsx"),
      "utf8",
    );

    expect(dwHomeSrc).toMatch(/isB2BSite:\s*true/);
    expect(dwVinSrc).toMatch(/isB2BSite/);
    expect(homeSrc).toMatch(/productHost = isB2BSite \? "dirtywine\.se" : null/);
    expect(productListSrc).toMatch(
      /const host: string \| null = isB2BSite \? "dirtywine\.se" : null/,
    );
  });
});
