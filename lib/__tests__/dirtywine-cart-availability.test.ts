import { describe, expect, it } from "vitest";

import {
  dirtyWineMaxOrderableQuantity,
  evaluateDirtyWineCartLines,
  normalizeCartWineId,
} from "@/lib/b2b/dirtywine-cart-availability";
import type { B2BPalletAssortment } from "@/lib/b2b-pallet-stock";

function assortment(
  partial: Partial<B2BPalletAssortment> & {
    stockMap: Map<string, number>;
    inTransit?: Set<string>;
    active?: Set<string>;
  },
): Pick<B2BPalletAssortment, "stockMap" | "inTransit" | "active"> {
  return {
    stockMap: partial.stockMap,
    inTransit: partial.inTransit ?? new Set(),
    active: partial.active ?? new Set(),
  };
}

describe("dirtywine cart availability", () => {
  it("normalizes merchandise ids with -default", () => {
    expect(normalizeCartWineId("wine-1-default")).toBe("wine-1");
  });

  it("rejects hidden and out_of_stock wines", () => {
    const snap = assortment({
      stockMap: new Map([["sold", 0]]),
      active: new Set(["sold"]),
    });

    expect(
      evaluateDirtyWineCartLines([{ wineId: "missing", quantity: 1 }], snap),
    ).toEqual([
      {
        wineId: "missing",
        reason: "hidden",
        remaining: 0,
        requested: 1,
      },
    ]);

    expect(
      evaluateDirtyWineCartLines([{ wineId: "sold", quantity: 2 }], snap),
    ).toEqual([
      {
        wineId: "sold",
        reason: "out_of_stock",
        remaining: 0,
        requested: 2,
      },
    ]);
  });

  it("caps quantity at remaining pallet stock", () => {
    const snap = assortment({
      stockMap: new Map([["in-stock", 3]]),
      active: new Set(["in-stock"]),
    });

    expect(dirtyWineMaxOrderableQuantity("in-stock-default", snap)).toBe(3);
    expect(
      evaluateDirtyWineCartLines(
        [{ wineId: "in-stock-default", quantity: 5 }],
        snap,
      ),
    ).toEqual([
      {
        wineId: "in-stock",
        reason: "quantity_exceeds_stock",
        remaining: 3,
        requested: 5,
      },
    ]);
    expect(
      evaluateDirtyWineCartLines(
        [{ wineId: "in-stock", quantity: 2 }],
        snap,
      ),
    ).toEqual([]);
  });
});

describe("fetchB2BPalletAssortment errors", () => {
  it("throws when the pallet query fails", async () => {
    const { fetchB2BPalletAssortment } = await import("@/lib/b2b-pallet-stock");

    const sb = {
      from() {
        return {
          select() {
            return {
              or: async () => ({
                data: null,
                error: { message: "relation missing" },
              }),
            };
          },
        };
      },
    };

    await expect(fetchB2BPalletAssortment(sb as never)).rejects.toThrow(
      /Dirty Wine pallet assortment/,
    );
  });
});
