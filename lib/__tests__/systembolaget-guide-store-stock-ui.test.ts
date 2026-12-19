import { describe, expect, it } from "vitest";

import {
  buildStockProductIdsQueryParam,
  chunkProductNumbers,
  cityStockLevel,
  filterWinesInStockOnly,
  formatGuideStockLabel,
  formatLocalStockTime,
  GUIDE_STOCK_BATCH_SIZE,
  isGuideWineInStock,
  parsePactSbStockStorage,
  serializePactSbStockStorage,
  stockProductIdsForGuideWines,
  storeStockLevel,
  type GuideStoreStockItem,
} from "@/lib/systembolaget/guide-store-stock-ui";

describe("stockProductIdsForGuideWines", () => {
  it("sends product_id (not product_number) and skips nulls", () => {
    const wines = [
      { product_number: "9502301", product_id: "57787451" },
      { product_number: "9203701", product_id: "68154168" },
      { product_number: "999", product_id: null },
      { product_number: "888", product_id: "  " },
      { product_number: "9502301", product_id: "57787451" },
    ];
    expect(stockProductIdsForGuideWines(wines)).toEqual([
      "57787451",
      "68154168",
    ]);
    expect(buildStockProductIdsQueryParam(wines)).toBe("57787451,68154168");
    // Article numbers must never appear in the stock query.
    expect(buildStockProductIdsQueryParam(wines)).not.toContain("9502301");
    expect(buildStockProductIdsQueryParam(wines)).not.toContain("9203701");
  });
});

describe("chunkProductNumbers", () => {
  it("batches more than 25 product ids into chunks of 25", () => {
    const ids = Array.from({ length: 60 }, (_, i) => String(100000 + i));
    const chunks = chunkProductNumbers(ids);
    expect(chunks).toHaveLength(3);
    expect(chunks[0]).toHaveLength(GUIDE_STOCK_BATCH_SIZE);
    expect(chunks[1]).toHaveLength(GUIDE_STOCK_BATCH_SIZE);
    expect(chunks[2]).toHaveLength(10);
    expect(chunks.flat()).toEqual(ids);
  });

  it("dedupes and skips empty ids", () => {
    expect(chunkProductNumbers(["1", "1", "", " 2 ", "2"])).toEqual([
      ["1", "2"],
    ]);
  });

  it("returns an empty list for no products", () => {
    expect(chunkProductNumbers([])).toEqual([]);
  });
});

describe("stock levels", () => {
  it("classifies store stock thresholds", () => {
    expect(storeStockLevel(0)).toBe("hollow");
    expect(storeStockLevel(1)).toBe("half");
    expect(storeStockLevel(3)).toBe("half");
    expect(storeStockLevel(4)).toBe("full");
    expect(storeStockLevel(12)).toBe("full");
  });

  it("classifies city store-count thresholds", () => {
    expect(cityStockLevel(0)).toBe("hollow");
    expect(cityStockLevel(1)).toBe("half");
    expect(cityStockLevel(2)).toBe("half");
    expect(cityStockLevel(3)).toBe("full");
  });
});

describe("formatGuideStockLabel — store mode", () => {
  const store = (
    partial: Partial<GuideStoreStockItem>,
  ): GuideStoreStockItem => ({
    stock: 0,
    shelf: null,
    isInStoreAssortment: true,
    ...partial,
  });

  it("formats in-stock SV/EN with count", () => {
    expect(
      formatGuideStockLabel({
        locale: "sv",
        mode: "store",
        variant: "card",
        item: store({ stock: 8 }),
      }),
    ).toEqual({ level: "full", text: "I lager · 8 st" });

    expect(
      formatGuideStockLabel({
        locale: "en",
        mode: "store",
        variant: "table",
        item: store({ stock: 8 }),
      }),
    ).toEqual({ level: "full", text: "In stock · 8" });
  });

  it("formats low stock SV/EN", () => {
    expect(
      formatGuideStockLabel({
        locale: "sv",
        mode: "store",
        variant: "card",
        item: store({ stock: 2 }),
      }),
    ).toEqual({ level: "half", text: "Få kvar · 2 st" });

    expect(
      formatGuideStockLabel({
        locale: "en",
        mode: "store",
        variant: "card",
        item: store({ stock: 2 }),
      }),
    ).toEqual({ level: "half", text: "Low stock · 2" });
  });

  it("formats out of store with order-to-store", () => {
    expect(
      formatGuideStockLabel({
        locale: "sv",
        mode: "store",
        variant: "card",
        item: store({ stock: 0, isInStoreAssortment: true }),
      }),
    ).toEqual({
      level: "hollow",
      text: "Ej i butik · Beställ till butik",
    });

    expect(
      formatGuideStockLabel({
        locale: "en",
        mode: "store",
        variant: "card",
        item: store({ stock: 0, isInStoreAssortment: true }),
      }),
    ).toEqual({
      level: "hollow",
      text: "Not in store · Order to store",
    });
  });

  it("formats order-item-only (not in store assortment)", () => {
    expect(
      formatGuideStockLabel({
        locale: "sv",
        mode: "store",
        variant: "card",
        item: store({ stock: 0, isInStoreAssortment: false }),
      }),
    ).toEqual({ level: "hollow", text: "Beställ till butik" });

    expect(
      formatGuideStockLabel({
        locale: "en",
        mode: "store",
        variant: "table",
        item: store({ stock: 0, isInStoreAssortment: false }),
      }),
    ).toEqual({ level: "hollow", text: "Order to store" });
  });

  it("returns null when item is missing", () => {
    expect(
      formatGuideStockLabel({
        locale: "sv",
        mode: "store",
        variant: "card",
        item: null,
      }),
    ).toBeNull();
  });
});

describe("formatGuideStockLabel — city mode", () => {
  const cityItem = (
    storesWithStock: number,
  ): GuideStoreStockItem => ({
    stock: storesWithStock * 2,
    shelf: null,
    isInStoreAssortment: storesWithStock > 0,
    storesWithStock,
  });

  it("formats card copy with city name", () => {
    expect(
      formatGuideStockLabel({
        locale: "sv",
        mode: "city",
        variant: "card",
        item: cityItem(4),
        city: "Stockholm",
        storeCount: 12,
      }),
    ).toEqual({
      level: "full",
      text: "I lager i 4 av 12 butiker i Stockholm",
    });

    expect(
      formatGuideStockLabel({
        locale: "en",
        mode: "city",
        variant: "card",
        item: cityItem(4),
        city: "Stockholm",
        storeCount: 12,
      }),
    ).toEqual({
      level: "full",
      text: "In stock in 4 of 12 stores in Stockholm",
    });
  });

  it("formats table copy without city name", () => {
    expect(
      formatGuideStockLabel({
        locale: "sv",
        mode: "city",
        variant: "table",
        item: cityItem(2),
        city: "Göteborg",
        storeCount: 8,
      }),
    ).toEqual({
      level: "half",
      text: "I lager i 2 av 8 butiker",
    });

    expect(
      formatGuideStockLabel({
        locale: "en",
        mode: "city",
        variant: "table",
        item: cityItem(1),
        city: "Malmö",
        storeCount: 5,
      }),
    ).toEqual({
      level: "half",
      text: "In stock in 1 of 5 stores",
    });
  });

  it("formats zero stores in city", () => {
    expect(
      formatGuideStockLabel({
        locale: "sv",
        mode: "city",
        variant: "card",
        item: cityItem(0),
        city: "Uppsala",
        storeCount: 3,
      }),
    ).toEqual({
      level: "hollow",
      text: "Ej i lager i Uppsala · Beställ till butik",
    });

    expect(
      formatGuideStockLabel({
        locale: "en",
        mode: "city",
        variant: "table",
        item: cityItem(0),
        city: "Uppsala",
        storeCount: 3,
      }),
    ).toEqual({
      level: "hollow",
      text: "Not in stock in Uppsala · Order to store",
    });
  });
});

describe("Bara viner i lager filtering", () => {
  it("hides out-of-stock wines and preserves original ranks (keyed by product_id)", () => {
    const wines = [
      { id: 1, product_id: "57787451", rank: 1 },
      { id: 2, product_id: "68154168", rank: 2 },
      { id: 3, product_id: "11111111", rank: 3 },
      { id: 4, product_id: "22222222", rank: 4 },
    ];
    const items: Record<string, GuideStoreStockItem | null> = {
      "57787451": { stock: 10, shelf: null, isInStoreAssortment: true },
      "68154168": { stock: 0, shelf: null, isInStoreAssortment: true },
      "11111111": { stock: 2, shelf: null, isInStoreAssortment: true },
      "22222222": { stock: 0, shelf: null, isInStoreAssortment: false },
    };

    const visible = filterWinesInStockOnly(wines, {
      mode: "store",
      getProductNumber: (w) => w.product_id,
      items,
    });

    expect(visible.map((w) => w.rank)).toEqual([1, 3]);
    expect(visible.map((w) => w.product_id)).toEqual(["57787451", "11111111"]);
  });

  it("uses storesWithStock for city mode", () => {
    expect(
      isGuideWineInStock("city", {
        stock: 0,
        shelf: null,
        isInStoreAssortment: true,
        storesWithStock: 0,
      }),
    ).toBe(false);
    expect(
      isGuideWineInStock("city", {
        stock: 5,
        shelf: null,
        isInStoreAssortment: true,
        storesWithStock: 2,
      }),
    ).toBe(true);
  });

  it("treats missing items as not in stock", () => {
    expect(isGuideWineInStock("store", null)).toBe(false);
    expect(isGuideWineInStock("store", undefined)).toBe(false);
  });
});

describe("localStorage payload", () => {
  it("round-trips store and city selections", () => {
    const storePayload = {
      enabled: true,
      selection: {
        type: "store" as const,
        storeId: "0102",
        name: "Stockholm / Flemminggatan",
      },
    };
    expect(parsePactSbStockStorage(serializePactSbStockStorage(storePayload)))
      .toEqual(storePayload);

    const cityPayload = {
      enabled: false,
      selection: {
        type: "city" as const,
        city: "Göteborg",
        storeCount: 14,
      },
    };
    expect(parsePactSbStockStorage(serializePactSbStockStorage(cityPayload)))
      .toEqual(cityPayload);
  });

  it("rejects malformed JSON", () => {
    expect(parsePactSbStockStorage("{")).toBeNull();
    expect(parsePactSbStockStorage(null)).toBeNull();
    expect(parsePactSbStockStorage('{"enabled":true,"selection":{}}')).toEqual(
      { enabled: true, selection: null },
    );
  });
});

describe("formatLocalStockTime", () => {
  it("formats HH:MM in the given locale", () => {
    const iso = "2026-12-19T14:05:00.000Z";
    const sv = formatLocalStockTime(iso, "sv");
    const en = formatLocalStockTime(iso, "en");
    expect(sv).toMatch(/^\d{2}:\d{2}$/);
    expect(en).toMatch(/^\d{2}:\d{2}$/);
  });
});
