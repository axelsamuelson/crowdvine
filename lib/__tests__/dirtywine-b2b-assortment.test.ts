import { beforeEach, describe, expect, it, vi } from "vitest";

const IN_STOCK = "wine-in-stock";
const SOLD_OUT = "wine-sold-out";
const LEGACY_ONLY = "wine-legacy-stock";

let wineIdsQueried: string[] = [];

function wineRow(id: string, name: string, b2bStock: number) {
  return {
    id,
    wine_name: name,
    vintage: "2024",
    grape_varieties: ["Grenache"],
    color: "red",
    handle: id,
    base_price_cents: 12000,
    cost_amount: 40,
    cost_currency: "SEK",
    b2b_stock: b2bStock,
    b2b_margin_percentage: null,
    label_image_path: null,
    producer_id: "prod-1",
    description: null,
    description_html: null,
    available_for_sale: true,
    alcohol_tax_cents: 0,
    margin_percentage: 20,
    producers: {
      name: "Producer",
      display_name: null,
      is_live: true,
      boost_active: false,
    },
  };
}

function queryBuilder(table: string) {
  const builder: Record<string, unknown> = {};
  const result = () => {
    if (table === "b2b_pallet_shipment_items") {
      return {
        data: [
          {
            wine_id: IN_STOCK,
            quantity: 10,
            quantity_sold: 2,
            shipment_id: "ship-1",
            b2b_pallet_shipments: {
              cost_cents: 10000,
              is_active: true,
              status: "active",
              is_new: false,
            },
          },
          {
            wine_id: SOLD_OUT,
            quantity: 4,
            quantity_sold: 4,
            shipment_id: "ship-1",
            b2b_pallet_shipments: {
              cost_cents: 10000,
              is_active: true,
              status: "active",
              is_new: false,
            },
          },
        ],
        error: null,
      };
    }
    if (table === "wines") {
      return {
        data: [
          wineRow(IN_STOCK, "In Stock", 0),
          wineRow(SOLD_OUT, "Sold Out", 0),
          wineRow(LEGACY_ONLY, "Legacy Stock", 12),
        ],
        error: null,
      };
    }
    return { data: [], error: null };
  };

  const proxy = new Proxy(builder, {
    get(_target, prop) {
      if (prop === "then") {
        return (
          resolve: (value: unknown) => unknown,
          reject?: (reason: unknown) => unknown,
        ) => Promise.resolve(result()).then(resolve, reject);
      }
      if (prop === "in") {
        return (column: string, ids: string[]) => {
          if (table === "wines" && column === "id") wineIdsQueried = [...ids];
          return proxy;
        };
      }
      return () => proxy;
    },
  });
  return proxy;
}

vi.mock("@/lib/supabase-admin", () => ({
  getSupabaseAdmin: () => ({
    from: (table: string) => queryBuilder(table),
  }),
}));

describe("fetchProductsData B2B assortment", () => {
  beforeEach(() => {
    wineIdsQueried = [];
    vi.resetModules();
  });

  it("lists pallet wines only and ignores legacy b2b_stock", async () => {
    const { fetchProductsData } = await import("@/lib/crowdvine/products-data");
    const products = await fetchProductsData({
      isB2BSite: true,
      displayCurrencyCode: "SEK",
      sekToDisplayRate: 1,
    });

    const byId = new Map(products.map((product) => [product.id, product]));
    expect([...byId.keys()].sort()).toEqual([IN_STOCK, SOLD_OUT].sort());
    expect(byId.get(IN_STOCK)?.b2bAvailability).toBe("in_stock");
    expect(byId.get(SOLD_OUT)?.b2bAvailability).toBe("out_of_stock");
    expect(byId.has(LEGACY_ONLY)).toBe(false);
    expect(wineIdsQueried).toEqual(expect.arrayContaining([IN_STOCK, SOLD_OUT]));
    expect(wineIdsQueried).not.toContain(LEGACY_ONLY);
  });
});
