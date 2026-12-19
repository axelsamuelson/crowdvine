import { beforeEach, describe, expect, it, vi } from "vitest";

import { producerShopPathFromName } from "@/lib/i18n/localized-routes";
import { producersDirectoryPathForLocale } from "@/lib/i18n/producers-directory";

const state = vi.hoisted(() => ({
  wineIds: [] as string[],
  stock: new Map<string, number>(),
  rows: [] as Record<string, unknown>[],
}));

vi.mock("@/lib/b2b-pallet-stock", () => ({
  fetchB2BPalletAssortment: vi.fn(async () => ({
    wineIds: state.wineIds,
    stockMap: state.stock,
    shippingMap: new Map(),
    inTransit: new Set<string>(),
    active: new Set(state.wineIds),
    isNew: new Set<string>(),
  })),
}));

vi.mock("@/lib/supabase-admin", () => ({
  getSupabaseAdmin: () => ({
    from: () => {
      const result = { data: state.rows, error: null };
      const proxy: object = new Proxy(
        {},
        {
          get(_target, prop) {
            if (prop === "then") {
              return (
                resolve: (value: unknown) => unknown,
                reject?: (reason: unknown) => unknown,
              ) => Promise.resolve(result).then(resolve, reject);
            }
            return () => proxy;
          },
        },
      );
      return proxy;
    },
  }),
}));

function wine(
  id: string,
  color: string,
  name: string,
  displayName: string | null = null,
) {
  return {
    id,
    color,
    grape_varieties: null,
    tags: [],
    region: "Languedoc",
    available_for_sale: true,
    producers: { name, display_name: displayName, is_live: true },
  };
}

describe("getDirtyWineMenu", () => {
  beforeEach(() => {
    state.wineIds = ["red-1", "red-2", "white-1", "orange-1", "rose-1"];
    state.stock = new Map([
      ["red-1", 4],
      ["red-2", 0],
      ["white-1", 2],
      ["orange-1", 1],
      ["rose-1", 0],
    ]);
    state.rows = [
      wine("red-1", "Red", "Alpha Cellar", "Alpha"),
      wine("red-2", "Red", "Alpha Cellar", "Alpha"),
      wine("white-1", "White", "Beta Domaine"),
      wine("orange-1", "Orange", "Gamma"),
      wine("rose-1", "Rose", "Gamma"),
      wine("off-1", "White", "Ghost Estate"),
    ];
  });

  it("counts only assortment colours and producers, and drops off-pallet wines", async () => {
    const { getDirtyWineMenu } = await import("@/lib/nav/dirtywine-menu");
    const menu = await getDirtyWineMenu("sv");

    expect(menu.total).toBe(5);
    expect(menu.inStock).toBe(3);
    expect(menu.colours.map((colour) => [colour.label, colour.count])).toEqual([
      ["Rött", 2],
      ["Vitt", 1],
      ["Orange", 1],
      ["Rosé", 1],
    ]);
    expect(menu.colours.reduce((sum, colour) => sum + colour.count, 0)).toBe(
      menu.total,
    );
    expect(menu.producers.map((producer) => [producer.label, producer.count])).toEqual([
      ["Alpha", 2],
      ["Beta Domaine", 1],
      ["Gamma", 2],
    ]);
    expect(menu.producers.reduce((sum, producer) => sum + producer.count, 0)).toBe(
      menu.total,
    );
    expect(menu.producers.map((producer) => producer.label)).not.toContain(
      "Ghost Estate",
    );
    expect(menu.producers[0]?.href).toBe(
      producerShopPathFromName("Alpha Cellar", "sv"),
    );
    expect(menu).not.toHaveProperty("regions");
    expect(menu).not.toHaveProperty("grapes");
  });

  it("keeps a blend in the total and its producer, and out of the colour links", async () => {
    state.wineIds = ["red-1", "blend-1"];
    state.stock = new Map([
      ["red-1", 1],
      ["blend-1", 1],
    ]);
    state.rows = [
      wine("red-1", "Red", "Alpha Cellar", "Alpha"),
      wine("blend-1", "Red & White", "Blend House"),
    ];

    const { getDirtyWineMenu } = await import("@/lib/nav/dirtywine-menu");
    const menu = await getDirtyWineMenu("sv");

    expect(menu.total).toBe(2);
    expect(menu.inStock).toBe(2);
    expect(menu.colours).toEqual([
      expect.objectContaining({ label: "Rött", count: 1, href: "/vin/rott-naturvin" }),
    ]);
    expect(menu.producers.map((producer) => producer.label).sort()).toEqual([
      "Alpha",
      "Blend House",
    ]);
  });
});

describe("dirtyWineMenuColumns", () => {
  it("caps desktop producers at 16 and links the rest to the directory", async () => {
    const { dirtyWineMenuColumns } = await import("@/lib/nav/dirtywine-menu");
    const producers = Array.from({ length: 17 }, (_, index) => ({
      label: `Producer ${String(index).padStart(2, "0")}`,
      href: `/vin/producer-${index}`,
      count: 1,
    }));
    const columns = dirtyWineMenuColumns(
      {
        total: 17,
        inStock: 17,
        colours: [],
        producers,
      },
      "sv",
    );
    const producerColumn = columns.find((column) => column.id === "producers");
    expect(producerColumn?.links).toHaveLength(17);
    expect(producerColumn?.links.at(-1)).toEqual({
      href: producersDirectoryPathForLocale("sv"),
      label: "Alla producenter",
    });
    expect(producerColumn?.links[0]?.label).toBe("Producer 00 (1)");
    expect(producerColumn?.links.some((link) => link.label.startsWith("Producer 16"))).toBe(
      false,
    );
  });
});
