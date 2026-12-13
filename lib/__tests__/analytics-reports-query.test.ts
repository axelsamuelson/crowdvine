import { describe, expect, it } from "vitest";
import { buildReportCsv } from "@/lib/analytics/v2/reports/csv";
import {
  buildChart,
  buildColumns,
  collapseHighCardinality,
  processReportQuery,
  topDim2Keys,
  zeroFillTimeRows,
  type ReportRpcRow,
} from "@/lib/analytics/v2/reports/query";
import {
  createDefaultReportConfig,
  type ReportConfig,
} from "@/lib/analytics/v2/reports/config";

function baseConfig(over: Partial<ReportConfig> = {}): ReportConfig {
  return {
    ...createDefaultReportConfig(new Date("2026-08-20T12:00:00Z")),
    from: "2026-08-07",
    to: "2026-08-10",
    datePreset: "custom",
    ...over,
  };
}

describe("zeroFillTimeRows", () => {
  it("fills missing days with zeros (dim1)", () => {
    const config = baseConfig({ dimensions: ["day"], metrics: ["sessions"] });
    const rows: ReportRpcRow[] = [
      { d1: "2026-08-07", sessions: 5, row_sessions: 5 },
      { d1: "2026-08-09", sessions: 2, row_sessions: 2 },
    ];
    const filled = zeroFillTimeRows(rows, config);
    expect(filled.map((r) => r.d1)).toEqual([
      "2026-08-07",
      "2026-08-08",
      "2026-08-09",
      "2026-08-10",
    ]);
    expect(filled[1]?.sessions).toBe(0);
    expect(filled[1]?.row_sessions).toBe(0);
  });

  it("fills missing weeks", () => {
    const config = baseConfig({
      dimensions: ["week"],
      metrics: ["sessions"],
      from: "2026-08-10",
      to: "2026-08-24",
    });
    const filled = zeroFillTimeRows([], config);
    expect(filled.length).toBeGreaterThanOrEqual(2);
    expect(filled.every((r) => r.sessions === 0)).toBe(true);
  });

  it("zero-fills when time is dimension 2", () => {
    const config = baseConfig({
      dimensions: ["channel", "day"],
      metrics: ["sessions"],
      from: "2026-08-07",
      to: "2026-08-09",
    });
    const rows: ReportRpcRow[] = [
      { d1: "organic", d2: "2026-08-07", sessions: 3, row_sessions: 3 },
      { d1: "direct", d2: "2026-08-09", sessions: 1, row_sessions: 1 },
    ];
    const filled = zeroFillTimeRows(rows, config);
    const organic = filled.filter((r) => r.d1 === "organic");
    const direct = filled.filter((r) => r.d1 === "direct");
    expect(organic.map((r) => r.d2)).toEqual([
      "2026-08-07",
      "2026-08-08",
      "2026-08-09",
    ]);
    expect(direct.map((r) => r.d2)).toEqual([
      "2026-08-07",
      "2026-08-08",
      "2026-08-09",
    ]);
    expect(organic.find((r) => r.d2 === "2026-08-08")?.sessions).toBe(0);
  });
});

describe("collapseHighCardinality / Övriga (chart only)", () => {
  it("keeps top 20 and merges rest as Övriga with computed conversion", () => {
    const config = baseConfig({
      dimensions: ["landing_path"],
      metrics: ["conversion_rate"],
      chartType: "bar_horizontal",
    });
    const rows: ReportRpcRow[] = Array.from({ length: 25 }, (_, i) => ({
      d1: `/p/${i}`,
      conversion_rate: 0.1,
      row_sessions: 25 - i,
      row_engaged: 5,
      row_purchase_sessions: i < 5 ? 2 : 0,
    }));
    const collapsed = collapseHighCardinality(rows, config, 20);
    expect(collapsed).toHaveLength(21);
    expect(collapsed[20]?.d1).toBe("Övriga");
    // rest rows i=20..24: sessions 5+4+3+2+1=15, purchase_sessions=0
    expect(collapsed[20]?.conversion_rate).toBe(0);
    expect(collapsed[20]?.row_sessions).toBe(15);
  });
});

describe("processReportQuery table vs chart", () => {
  it("does not collapse table/CSV rows to top 20 + Övriga", () => {
    const config = baseConfig({
      dimensions: ["landing_path"],
      metrics: ["sessions"],
      chartType: "bar_horizontal",
      from: "2026-08-07",
      to: "2026-08-07",
    });
    const rows: ReportRpcRow[] = Array.from({ length: 25 }, (_, i) => ({
      d1: `/p/${i}`,
      sessions: 25 - i,
      row_sessions: 25 - i,
    }));
    const result = processReportQuery(
      {
        rows,
        totals: { sessions: 325 },
        status: {
          clean_before_filters: 325,
          clean_after_filters: 325,
          unlinked_purchases: 0,
          refreshed_at: null,
          truncated: false,
          total_rows: 25,
        },
      },
      config,
    );
    expect(result.rows).toHaveLength(25);
    expect(result.rows.some((r) => r.d1 === "Övriga")).toBe(false);
    expect(result.chart.points.some((p) => p.label === "Övriga")).toBe(true);
    expect(result.chart.points).toHaveLength(21);
  });

  it("renders one chart series per selected metric (1 dimension)", () => {
    const config = baseConfig({
      dimensions: ["day"],
      metrics: ["sessions", "conversion_rate"],
      chartType: "line",
    });
    const chart = buildChart(
      [
        {
          d1: "2026-08-07",
          sessions: 10,
          conversion_rate: 0.2,
          row_sessions: 10,
        },
      ],
      config,
    );
    expect(chart.series.map((s) => s.key)).toEqual([
      "sessions",
      "conversion_rate",
    ]);
    expect(chart.dualAxis).toBe(true);
    expect(chart.series[0]?.yAxisId).toBe("left");
    expect(chart.series[1]?.yAxisId).toBe("right");
  });
});

describe("2-dim chart series top 8 + Övriga", () => {
  it("limits dim2 series to 8 + Övriga for additive metrics", () => {
    const config = baseConfig({
      dimensions: ["day", "channel"],
      metrics: ["sessions"],
      chartType: "line",
      from: "2026-08-07",
      to: "2026-08-07",
    });
    const channels = [
      "organic",
      "direct",
      "social",
      "referral",
      "ai",
      "paid",
      "internal",
      "c1",
      "c2",
      "c3",
    ];
    const rows: ReportRpcRow[] = channels.map((c, i) => ({
      d1: "2026-08-07",
      d2: c,
      sessions: 100 - i,
      row_sessions: 100 - i,
    }));
    const { keys, hasOther } = topDim2Keys(rows, "sessions", 8);
    expect(keys).toHaveLength(8);
    expect(hasOther).toBe(true);

    const chart = buildChart(rows, config);
    expect(chart.series.length).toBe(9);
    expect(chart.series[8]?.label).toBe("Övriga");
  });

  it("omits Övriga for non-additive metrics (rates / visitors)", () => {
    const config = baseConfig({
      dimensions: ["day", "channel"],
      metrics: ["conversion_rate"],
      chartType: "line",
      from: "2026-08-07",
      to: "2026-08-07",
    });
    const rows: ReportRpcRow[] = Array.from({ length: 10 }, (_, i) => ({
      d1: "2026-08-07",
      d2: `c${i}`,
      conversion_rate: 0.1 * (10 - i),
      row_sessions: 10,
    }));
    const { hasOther } = topDim2Keys(rows, "conversion_rate", 8);
    expect(hasOther).toBe(false);
    const chart = buildChart(rows, config);
    expect(chart.series.some((s) => s.label === "Övriga")).toBe(false);
    expect(chart.series).toHaveLength(8);
  });
});

describe("buildReportCsv", () => {
  it("emits UTF-8 BOM, semicolon headers, rows and Totalt", () => {
    const config = baseConfig({
      dimensions: ["day"],
      metrics: ["sessions", "engagement_rate"],
    });
    const columns = buildColumns(config);
    const csv = buildReportCsv({
      columns,
      rows: [
        { d1: "2026-08-07", sessions: 10, engagement_rate: 0.4 },
        { d1: "2026-08-08", sessions: 5, engagement_rate: 0.2 },
      ],
      totals: { sessions: 15, engagement_rate: 0.333 },
      dimensions: config.dimensions,
    });
    expect(csv.startsWith("\uFEFF")).toBe(true);
    const body = csv.slice(1);
    const lines = body.split("\n");
    expect(lines[0]).toBe("Dag;Besök;Engagemangsgrad");
    expect(lines[1]).toBe("2026-08-07;10;40,0");
    expect(lines[2]).toBe("2026-08-08;5;20,0");
    expect(lines[3]?.startsWith("Totalt;15;")).toBe(true);
  });

  it("escapes quotes and semicolons in cells", () => {
    const config = baseConfig({
      dimensions: ["landing_path"],
      metrics: ["sessions"],
    });
    const columns = buildColumns(config);
    const csv = buildReportCsv({
      columns,
      rows: [{ d1: 'a;b "c"', sessions: 1 }],
      totals: { sessions: 1 },
      dimensions: config.dimensions,
    });
    expect(csv).toContain('"a;b ""c"""');
  });

  it("CSV includes all high-cardinality rows (no Övriga collapse)", () => {
    const config = baseConfig({
      dimensions: ["landing_path"],
      metrics: ["sessions"],
      from: "2026-08-07",
      to: "2026-08-07",
    });
    const rows: ReportRpcRow[] = Array.from({ length: 25 }, (_, i) => ({
      d1: `/p/${i}`,
      sessions: 1,
      row_sessions: 1,
    }));
    const processed = processReportQuery(
      {
        rows,
        totals: { sessions: 25 },
        status: {
          clean_before_filters: 25,
          clean_after_filters: 25,
          unlinked_purchases: 0,
          refreshed_at: null,
        },
      },
      config,
    );
    const csv = buildReportCsv({
      columns: processed.columns,
      rows: processed.rows,
      totals: processed.totals,
      dimensions: config.dimensions,
    });
    const dataLines = csv.slice(1).split("\n").slice(1, -1);
    expect(dataLines).toHaveLength(25);
    expect(csv).not.toContain("Övriga");
  });
});

describe("processReportQuery", () => {
  it("returns columns, zero-filled rows, chart and status", () => {
    const config = baseConfig({
      dimensions: ["day"],
      metrics: ["sessions"],
      chartType: "line",
    });
    const result = processReportQuery(
      {
        rows: [{ d1: "2026-08-07", sessions: 3, row_sessions: 3 }],
        totals: { sessions: 3 },
        status: {
          clean_before_filters: 10,
          clean_after_filters: 3,
          unlinked_purchases: 1,
          refreshed_at: null,
          truncated: false,
          total_rows: 1,
        },
      },
      config,
    );
    expect(result.columns[0]?.label).toBe("Dag");
    expect(result.rows).toHaveLength(4);
    expect(result.chart.type).toBe("line");
    expect(result.status.unlinked_purchases).toBe(1);
  });

  it("skips zero-fill when the RPC result is truncated", () => {
    const config = baseConfig({
      dimensions: ["day", "landing_path"],
      metrics: ["sessions"],
      chartType: "line",
      from: "2026-08-07",
      to: "2026-08-10",
    });
    const result = processReportQuery(
      {
        rows: [
          { d1: "2026-08-07", d2: "/a", sessions: 4, row_sessions: 4 },
        ],
        totals: { sessions: 4 },
        status: {
          clean_before_filters: 4,
          clean_after_filters: 4,
          unlinked_purchases: 0,
          refreshed_at: null,
          truncated: true,
          total_rows: 501,
        },
      },
      config,
    );
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]?.d1).toBe("2026-08-07");
    expect(result.rows.some((r) => r.sessions === 0)).toBe(false);
  });
});
