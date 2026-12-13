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
  it("fills missing days with zeros", () => {
    const config = baseConfig({ dimensions: ["day"], metrics: ["sessions"] });
    const rows: ReportRpcRow[] = [
      { d1: "2026-08-07", sessions: 5 },
      { d1: "2026-08-09", sessions: 2 },
    ];
    const filled = zeroFillTimeRows(rows, config);
    expect(filled.map((r) => r.d1)).toEqual([
      "2026-08-07",
      "2026-08-08",
      "2026-08-09",
      "2026-08-10",
    ]);
    expect(filled[1]?.sessions).toBe(0);
  });

  it("fills missing weeks", () => {
    const config = baseConfig({
      dimensions: ["week"],
      metrics: ["sessions"],
      from: "2026-08-10",
      to: "2026-08-24",
    });
    const filled = zeroFillTimeRows([], config);
    // 2026-08-10 is Monday; weeks 08-10 and 08-17 and 08-24
    expect(filled.length).toBeGreaterThanOrEqual(2);
    expect(filled.every((r) => r.sessions === 0)).toBe(true);
  });
});

describe("collapseHighCardinality / Övriga", () => {
  it("keeps top 20 and merges rest as Övriga", () => {
    const config = baseConfig({
      dimensions: ["landing_path"],
      metrics: ["sessions"],
      chartType: "bar_horizontal",
    });
    const rows: ReportRpcRow[] = Array.from({ length: 25 }, (_, i) => ({
      d1: `/p/${i}`,
      sessions: 25 - i,
    }));
    const collapsed = collapseHighCardinality(rows, config, 20);
    expect(collapsed).toHaveLength(21);
    expect(collapsed[20]?.d1).toBe("Övriga");
    // sessions 5+4+3+2+1 = 15
    expect(collapsed[20]?.sessions).toBe(15);
  });
});

describe("2-dim chart series top 8 + Övriga", () => {
  it("limits dim2 series to 8 + Övriga", () => {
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
    }));
    const { keys, hasOther } = topDim2Keys(rows, "sessions", 8);
    expect(keys).toHaveLength(8);
    expect(hasOther).toBe(true);

    const chart = buildChart(rows, config);
    expect(chart.series.length).toBe(9);
    expect(chart.series[8]?.label).toBe("Övriga");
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
        rows: [{ d1: "2026-08-07", sessions: 3 }],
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
});
