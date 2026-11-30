import { describe, expect, it } from "vitest";
import {
  aggregateProducerCtr,
  pickTopCollectionsByCtr,
  POPULAR_MENU_LIMIT,
  POPULAR_PRODUCER_LIMIT,
  rankByPdpViews,
  type ProducerCtrStats,
} from "../producer-ctr";

const collections = [
  { id: "a", handle: "alpha", title: "Alpha" },
  { id: "b", handle: "beta", title: "Beta" },
  { id: "c", handle: "gamma", title: "Gamma" },
  { id: "d", handle: "delta", title: "Delta" },
  { id: "e", handle: "epsilon", title: "Epsilon" },
  { id: "f", handle: "zeta", title: "Zeta" },
  { id: "g", handle: "eta", title: "Eta" },
  { id: "h", handle: "theta", title: "Theta" },
  { id: "boxes", handle: "wine-boxes", title: "Wine Boxes" },
];

function stats(
  partial: Partial<ProducerCtrStats> & { clicks: number },
): ProducerCtrStats {
  return {
    impressions: partial.impressions ?? 0,
    clicks: partial.clicks,
    uniqueVisitors: partial.uniqueVisitors ?? 0,
    ctr: partial.ctr ?? 0,
  };
}

describe("producer CTR", () => {
  it("counts list appearances as impressions and detail views as clicks", () => {
    const aggregated = aggregateProducerCtr([
      {
        event_type: "product_list_viewed",
        event_metadata: { producerIds: ["a", "b", "a"] },
        session_id: "s1",
      },
      {
        event_type: "product_viewed",
        event_metadata: { producerId: "a" },
        visitor_id: "v1",
        session_id: "s2",
      },
      {
        event_type: "product_viewed",
        event_metadata: { producerId: "b" },
        visitor_id: "v2",
        session_id: "s3",
      },
      {
        event_type: "product_viewed",
        event_metadata: { producerId: "b" },
        visitor_id: "v2",
        session_id: "s4",
      },
    ]);

    expect(aggregated.get("a")).toMatchObject({
      impressions: 2,
      clicks: 1,
      uniqueVisitors: 1,
      ctr: 0.5,
    });
    expect(aggregated.get("b")).toMatchObject({
      impressions: 1,
      clicks: 2,
      uniqueVisitors: 1,
      ctr: 2,
    });
  });

  it("ignores likely_bot product_viewed events", () => {
    const aggregated = aggregateProducerCtr([
      {
        event_type: "product_viewed",
        event_metadata: { producerId: "a", likely_bot: true },
        session_id: "bot",
      },
      {
        event_type: "product_viewed",
        event_metadata: { producerId: "a" },
        session_id: "human",
      },
    ]);
    expect(aggregated.get("a")).toMatchObject({ clicks: 1, uniqueVisitors: 1 });
  });

  it("keeps POPULAR_MENU_LIMIT at 7", () => {
    expect(POPULAR_MENU_LIMIT).toBe(7);
    expect(POPULAR_PRODUCER_LIMIT).toBe(7);
  });
});

describe("rankByPdpViews", () => {
  it("ranks by PDP clicks before unique visitors and title", () => {
    const views = new Map([
      ["a", { clicks: 36, uniqueVisitors: 30 }],
      ["b", { clicks: 36, uniqueVisitors: 25 }],
      ["c", { clicks: 21, uniqueVisitors: 19 }],
      ["d", { clicks: 21, uniqueVisitors: 17 }],
    ]);
    const top = rankByPdpViews(
      [
        { id: "d", title: "Peira Levada" },
        { id: "c", title: "Thomas Chany" },
        { id: "b", title: "La Marotte" },
        { id: "a", title: "David Behar" },
      ],
      views,
      3,
    );
    expect(top.map((item) => item.id)).toEqual(["a", "b", "c"]);
  });

  it("puts items without stats last, sorted by title", () => {
    const views = new Map([["b", { clicks: 2, uniqueVisitors: 2 }]]);
    const top = rankByPdpViews(
      [
        { id: "c", title: "Zeta" },
        { id: "a", title: "Alpha" },
        { id: "b", title: "Beta" },
      ],
      views,
      3,
    );
    expect(top.map((item) => item.id)).toEqual(["b", "a", "c"]);
  });

  it("returns at most seven items and prefers PDP views over CTR", () => {
    const views = new Map(
      collections
        .filter((c) => c.handle !== "wine-boxes")
        .map((c, index) => [
          c.id,
          {
            clicks: 10 - index,
            uniqueVisitors: 1,
          },
        ]),
    );
    // High CTR but low clicks should not win under rankByPdpViews.
    const ctrStats = new Map<string, ProducerCtrStats>([
      ["h", stats({ clicks: 1, impressions: 1, ctr: 1, uniqueVisitors: 1 })],
      ["a", stats({ clicks: 10, impressions: 100, ctr: 0.1, uniqueVisitors: 8 })],
    ]);
    const byCtr = pickTopCollectionsByCtr(collections, ctrStats, 2);
    expect(byCtr.map((item) => item.id)[0]).toBe("h");

    const byPdp = rankByPdpViews(
      collections.filter((c) => c.handle !== "wine-boxes"),
      views,
    );
    expect(byPdp).toHaveLength(POPULAR_MENU_LIMIT);
    expect(byPdp[0].id).toBe("a");
    expect(byPdp.some((item) => item.handle === "wine-boxes")).toBe(false);
  });
});

describe("wine-boxes filter", () => {
  it("is excluded before rankByPdpViews (same as pickPopularProducerCollections)", () => {
    const producers = collections.filter((c) => c.handle !== "wine-boxes");
    const views = new Map(
      producers.map((c) => [c.id, { clicks: 1, uniqueVisitors: 1 }]),
    );
    const top = rankByPdpViews(producers, views, 7);
    expect(top.some((item) => item.handle === "wine-boxes")).toBe(false);
    expect(top).toHaveLength(7);
  });
});
