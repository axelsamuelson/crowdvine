import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { filterB2BAssortment } from "@/lib/crowdvine/b2b-assortment-filter";

describe("filterB2BAssortment", () => {
  const catalog = [
    { id: "1", handle: "in-stock", b2bAvailability: "in_stock" },
    { id: "2", handle: "incoming", b2bAvailability: "incoming" },
    { id: "3", handle: "sold-out", b2bAvailability: "out_of_stock" },
    { id: "4", handle: "outside-assortment", b2bAvailability: "hidden" },
    { id: "5", handle: "no-flag" },
  ] as const;

  it("keeps the full catalog on PACT (isB2BSite false)", () => {
    expect(filterB2BAssortment(catalog, false)).toHaveLength(5);
  });

  it("drops only hidden wines on Dirty Wine; keeps in/incoming/out (+ unset)", () => {
    const visible = filterB2BAssortment(catalog, true);
    expect(visible.map((p) => p.handle)).toEqual([
      "in-stock",
      "incoming",
      "sold-out",
      "no-flag",
    ]);
    expect(visible.some((p) => p.b2bAvailability === "hidden")).toBe(false);
  });
});

describe("products-data uses assortment filter", () => {
  it("wires filterB2BAssortment for both product list paths", () => {
    const src = readFileSync(
      resolve(process.cwd(), "lib/crowdvine/products-data.ts"),
      "utf8",
    );
    expect(src).toMatch(/filterB2BAssortment\(products,\s*isB2BSite\)/);
    expect(src).toMatch(
      /filterB2BAssortment\(collectionProducts,\s*isB2BSite\)/,
    );
  });
});
