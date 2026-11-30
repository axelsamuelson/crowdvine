import { describe, expect, it } from "vitest";
import {
  alignEnd,
  bucketBounds,
  buildChartRows,
  formatPeriodDelta,
  groupAnnotationsByBucket,
  isBucketInProgress,
  splitLastSegment,
  trailingAverage,
} from "@/lib/analytics/v2/timeseries";

const day = (date: string, sessions: number, engaged = 0) => ({
  day: date,
  bucket: date,
  sessions,
  engaged,
  plp: 0,
  pdp: 0,
  cart: 0,
  checkout: 0,
  purchases: 0,
});

describe("timeseries helpers", () => {
  it("keeps a 7-day mean null until the window is full", () => {
    const values = [1, 1, 1, 1, 1, 1, 7];
    const mean = trailingAverage(values);
    expect(mean.slice(0, 6).every((v) => v == null)).toBe(true);
    expect(mean[6]).toBeCloseTo(13 / 7);
  });

  it("lines up the ends when the previous window is shorter", () => {
    expect(alignEnd(4, ["a", "b"])).toEqual([null, null, "a", "b"]);
  });

  it("dashes only the last segment of an open bucket", () => {
    const split = splitLastSegment([1, 2, 3], true);
    expect(split.solid).toEqual([1, 2, null]);
    expect(split.dash).toEqual([null, 2, 3]);
    expect(splitLastSegment([1, null], true).dash).toEqual([null, null]);
  });

  it("treats today, the current week and the current month as in progress", () => {
    expect(isBucketInProgress("2026-11-28", "day", "2026-11-28")).toBe(true);
    expect(isBucketInProgress("2026-11-27", "day", "2026-11-28")).toBe(false);
    expect(isBucketInProgress("2026-11-23", "week", "2026-11-28")).toBe(true);
    expect(isBucketInProgress("2026-11-16", "week", "2026-11-28")).toBe(false);
    expect(isBucketInProgress("2026-11", "month", "2026-11-28")).toBe(true);
    expect(isBucketInProgress("2026-10", "month", "2026-11-28")).toBe(false);
  });

  it("expands a bucket to the dates a click should filter", () => {
    expect(bucketBounds("2026-11-23", "week")).toEqual({
      from: "2026-11-23",
      to: "2026-11-29",
    });
    expect(bucketBounds("2026-02", "month")).toEqual({
      from: "2026-02-01",
      to: "2026-02-28",
    });
  });

  it("omits a percent when the previous period is zero", () => {
    const text = formatPeriodDelta(4, 0, "count");
    expect(text).toContain("+4");
    expect(text).not.toContain("%");
    expect(text).toContain("mot föregående");
  });

  it("marks the open day and draws its moving-average segment dashed", () => {
    const series = Array.from({ length: 8 }, (_, i) =>
      day(`2026-11-${String(21 + i).padStart(2, "0")}`, i + 1),
    );
    const rows = buildChartRows({
      series,
      previous: series.map((point) => day(point.day, point.sessions)),
      grain: "day",
      mode: "count",
      primary: "sessions",
      secondary: null,
      today: "2026-11-28",
    });
    expect(rows[7]?.incomplete).toBe(true);
    expect(rows[6]?.primarySolid).not.toBeNull();
    expect(rows[7]?.primarySolid).toBeNull();
    expect(rows[7]?.primaryDash).not.toBeNull();
    expect(rows[7]?.primaryDaily).toBe(8);
    expect(rows[0]?.primaryPlot).toBeNull();
  });

  it("computes weekly share and hides release annotations by default", () => {
    const rows = buildChartRows({
      series: [
        {
          day: "2026-11-16",
          bucket: "2026-11-16",
          sessions: 40,
          engaged: 10,
          plp: 0,
          pdp: 0,
          cart: 0,
          checkout: 0,
          purchases: 0,
        },
      ],
      previous: null,
      grain: "week",
      mode: "share",
      primary: "engaged",
      secondary: null,
      today: "2026-11-28",
    });
    expect(rows[0]?.primaryPlot).toBeCloseTo(0.25);
    expect(rows[0]?.incomplete).toBe(false);

    const groups = groupAnnotationsByBucket(
      [
        {
          id: "1",
          date: "2026-11-18",
          label: "Release",
          category: "release",
          url: "https://pactwines.com",
        },
        {
          id: "2",
          date: "2026-11-18",
          label: "Kampanj",
          category: "campaign",
        },
      ],
      "week",
      new Set(["release"]),
      new Set(["2026-11-16"]),
    );
    expect(groups).toHaveLength(1);
    expect(groups[0]?.items.map((item) => item.id)).toEqual(["2"]);
  });
});
