import { describe, expect, it } from "vitest";
import {
  aggregateGrapePdpViews,
  pickPopularGrapes,
} from "../grape-pdp-rank";
import { POPULAR_MENU_LIMIT } from "../producer-ctr";
import { grapeMatchKey } from "@/lib/grape-match";

describe("grape PDP ranking", () => {
  it("matches grape names exactly (Grenache ≠ Grenache Blanc)", () => {
    const wines = [
      {
        id: "w1",
        grape_varieties: "Grenache Blanc, Roussanne",
        available_for_sale: true,
      },
      {
        id: "w2",
        grape_varieties: "Grenache, Syrah",
        available_for_sale: true,
      },
    ];
    const views = new Map([
      ["w1", { pdpViews: 10, uniqueVisitors: 8 }],
      ["w2", { pdpViews: 5, uniqueVisitors: 4 }],
    ]);
    const aggregated = aggregateGrapePdpViews(wines, views);
    expect(aggregated.get(grapeMatchKey("Grenache"))?.clicks).toBe(5);
    expect(aggregated.get(grapeMatchKey("Grenache Blanc"))?.clicks).toBe(10);
    expect(aggregated.get(grapeMatchKey("Roussanne"))?.clicks).toBe(10);
  });

  it("counts a multi-grape wine toward each grape", () => {
    const wines = [
      {
        id: "blend",
        grape_varieties: "Carignan; Cinsault, Syrah",
        available_for_sale: true,
      },
    ];
    const views = new Map([["blend", { pdpViews: 7, uniqueVisitors: 6 }]]);
    const aggregated = aggregateGrapePdpViews(wines, views);
    expect(aggregated.get(grapeMatchKey("Carignan"))?.clicks).toBe(7);
    expect(aggregated.get(grapeMatchKey("Cinsault"))?.clicks).toBe(7);
    expect(aggregated.get(grapeMatchKey("Syrah"))?.clicks).toBe(7);
  });

  it("excludes grapes that only appear on non-sellable wines", () => {
    const wines = [
      {
        id: "sold-out",
        grape_varieties: "Gamay",
        available_for_sale: false,
      },
      {
        id: "live",
        grape_varieties: "Syrah",
        available_for_sale: true,
      },
    ];
    const views = new Map([
      ["sold-out", { pdpViews: 100, uniqueVisitors: 90 }],
      ["live", { pdpViews: 1, uniqueVisitors: 1 }],
    ]);
    const top = pickPopularGrapes(wines, views, 7);
    expect(top.map((g) => g.title)).toEqual(["Syrah"]);
  });

  it("returns at most seven grapes ranked by PDP views", () => {
    const names = [
      "Grenache",
      "Carignan",
      "Cinsault",
      "Syrah",
      "Gamay",
      "Grenache Blanc",
      "Roussanne",
      "Chardonnay",
      "Vermentino",
    ];
    const wines = names.map((name, index) => ({
      id: `w${index}`,
      grape_varieties: name,
      available_for_sale: true,
    }));
    const views = new Map(
      names.map((_, index) => [
        `w${index}`,
        { pdpViews: 100 - index * 10, uniqueVisitors: 50 - index },
      ]),
    );
    const top = pickPopularGrapes(wines, views);
    expect(top).toHaveLength(POPULAR_MENU_LIMIT);
    expect(top.map((g) => g.title)).toEqual(names.slice(0, 7));
  });

  it("breaks equal PDP views with unique visitors then Swedish name", () => {
    const wines = [
      { id: "1", grape_varieties: "Alpha", available_for_sale: true },
      { id: "2", grape_varieties: "Beta", available_for_sale: true },
      { id: "3", grape_varieties: "Gamma", available_for_sale: true },
    ];
    const views = new Map([
      ["1", { pdpViews: 10, uniqueVisitors: 5 }],
      ["2", { pdpViews: 10, uniqueVisitors: 8 }],
      ["3", { pdpViews: 10, uniqueVisitors: 8 }],
    ]);
    const top = pickPopularGrapes(wines, views, 3);
    expect(top.map((g) => g.title)).toEqual(["Beta", "Gamma", "Alpha"]);
  });
});
