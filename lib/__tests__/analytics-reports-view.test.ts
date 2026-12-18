import { describe, expect, it, beforeEach, afterEach, vi } from "vitest";
import { defaultTimeDimensionForRange } from "@/lib/analytics/v2/reports/default-grouping";
import {
  isLowVolumeRow,
  partialPeriodLabel,
} from "@/lib/analytics/v2/reports/partial-period";
import { decideDualAxis } from "@/lib/analytics/v2/reports/dual-axis";
import {
  REPORT_DATE_ERROR,
  areReportDatesReady,
  clampReportDateToEarliest,
  commitReportDateInput,
  isValidReportDateInput,
  reportDateFieldError,
} from "@/lib/analytics/v2/reports/date-validation";
import { ANALYTICS_V2_EARLIEST } from "@/lib/analytics/v2/filters";
import {
  ADMIN_NAV_HIDDEN_KEY,
  ADMIN_REPORT_PANEL_HIDDEN_KEY,
  readLocalStorageFlag,
  writeLocalStorageFlag,
} from "@/lib/admin/panel-visibility";
import {
  buildChart,
  dimensionValueLabel,
  formatReportMonthLabel,
  processReportQuery,
  type ReportRpcRow,
} from "@/lib/analytics/v2/reports/query";
import {
  REPORT_DIMENSIONS,
  createDefaultReportConfig,
  dimensionChipLabel,
  formatDimsMetricsSummary,
  parseSavedReportConfig,
  type ReportConfig,
} from "@/lib/analytics/v2/reports/config";

function baseConfig(over: Partial<ReportConfig> = {}): ReportConfig {
  return {
    ...createDefaultReportConfig(new Date("2026-08-20T12:00:00Z")),
    from: "2026-08-07",
    to: "2026-08-10",
    datePreset: "custom",
    dimensions: ["day"],
    ...over,
  };
}

describe("defaultTimeDimensionForRange", () => {
  it("uses day for 27-day inclusive range", () => {
    // 2026-08-07 .. 2026-09-02 = 27 days
    expect(defaultTimeDimensionForRange("2026-08-07", "2026-09-02")).toBe(
      "day",
    );
  });

  it("uses week for 28-day inclusive range", () => {
    // 2026-08-07 .. 2026-09-03 = 28 days
    expect(defaultTimeDimensionForRange("2026-08-07", "2026-09-03")).toBe(
      "week",
    );
  });

  it("createDefaultReportConfig uses week for last_30; saved reports keep choice", () => {
    const fresh = createDefaultReportConfig(new Date("2026-12-13T12:00:00Z"));
    expect(fresh.dimensions).toEqual(["week"]);

    const saved = parseSavedReportConfig(
      {
        ...fresh,
        dimensions: ["day"],
        sortKey: "day",
        datePreset: "custom",
        from: "2026-11-14",
        to: "2026-12-13",
      },
      new Date("2026-12-13T12:00:00Z"),
    );
    expect(saved.ok).toBe(true);
    if (saved.ok) {
      expect(saved.config.dimensions).toEqual(["day"]);
    }
  });
});

describe("partialPeriodLabel", () => {
  it("marks first week as delvecka when range starts mid-week", () => {
    // Week of 2026-08-03 (Mon) but data from 2026-08-07
    expect(
      partialPeriodLabel("week", "2026-08-03", "2026-08-07", "2026-12-09"),
    ).toBe("delvecka");
  });

  it("marks last week as delvecka when range ends before Sunday", () => {
    expect(
      partialPeriodLabel("week", "2026-12-07", "2026-08-07", "2026-12-09"),
    ).toBe("delvecka");
  });

  it("does not mark a fully covered week", () => {
    expect(
      partialPeriodLabel("week", "2026-08-10", "2026-08-07", "2026-12-09"),
    ).toBe(null);
  });

  it("marks partial month as delmånad", () => {
    expect(
      partialPeriodLabel("month", "2026-08", "2026-08-07", "2026-12-09"),
    ).toBe("delmånad");
  });

  it("grey-row threshold is independent of partial period", () => {
    expect(isLowVolumeRow(24)).toBe(true);
    expect(isLowVolumeRow(30)).toBe(false);
    expect(isLowVolumeRow(0)).toBe(false);
    // A partial week can still have ≥30 visits
    expect(
      partialPeriodLabel("week", "2026-12-07", "2026-08-07", "2026-12-09"),
    ).toBe("delvecka");
    expect(isLowVolumeRow(96)).toBe(false);
  });
});

describe("decideDualAxis", () => {
  it("dual when count + share", () => {
    const d = decideDualAxis(["sessions", "engagement_rate"]);
    expect(d.dualAxis).toBe(true);
    expect(d.rightAxis.has("engagement_rate")).toBe(true);
    expect(d.leftFormat).toBe("number");
    expect(d.rightFormat).toBe("percent");
  });

  it("dual when kronor + count", () => {
    const d = decideDualAxis([
      "purchase_value_net_sek",
      "purchases_net",
    ]);
    expect(d.dualAxis).toBe(true);
    expect(d.rightAxis.has("purchase_value_net_sek")).toBe(true);
    expect(d.leftFormat).toBe("number");
    expect(d.rightFormat).toBe("sek");
  });

  it("no dual for counts only", () => {
    const d = decideDualAxis(["sessions", "purchase_sessions"]);
    expect(d.dualAxis).toBe(false);
  });

  it("buildChart enables dual for horizontal bars (count + share)", () => {
    const chart = buildChart(
      [{ d1: "/a", sessions: 10, bounce_rate: 0.4, row_sessions: 10 }],
      baseConfig({
        dimensions: ["landing_path"],
        metrics: ["sessions", "bounce_rate"],
        chartType: "bar_horizontal",
      }),
    );
    expect(chart.dualAxis).toBe(true);
    expect(chart.type).toBe("bar_horizontal");
  });

  it("buildChart enables dual for kronor + count", () => {
    const chart = buildChart(
      [
        {
          d1: "2026-10",
          purchases_net: 2,
          purchase_value_net_sek: 3000,
          row_sessions: 40,
        },
      ],
      baseConfig({
        dimensions: ["month"],
        metrics: ["purchases_net", "purchase_value_net_sek"],
        chartType: "bar",
        from: "2026-08-07",
        to: "2026-12-09",
      }),
    );
    expect(chart.dualAxis).toBe(true);
    expect(chart.series.find((s) => s.key === "purchase_value_net_sek")?.yAxisId).toBe(
      "right",
    );
    expect(chart.points[0]?.label).toBe("okt 2026");
  });
});

describe("dimensionValueLabel month / week", () => {
  it("formats month keys as lower-case sv abbreviations", () => {
    expect(formatReportMonthLabel("2026-10")).toBe("okt 2026");
    expect(formatReportMonthLabel("2026-01")).toBe("jan 2026");
    expect(dimensionValueLabel("month", "2026-10")).toBe("okt 2026");
    expect(dimensionValueLabel("month", "2026-12-01")).toBe("dec 2026");
  });

  it("keeps week bucket dates as-is", () => {
    expect(dimensionValueLabel("week", "2026-10-05")).toBe("2026-10-05");
    expect(dimensionValueLabel("day", "2026-10-05")).toBe("2026-10-05");
  });
});

describe("date validation", () => {
  it("rejects incomplete / invalid dates", () => {
    expect(isValidReportDateInput("2026-13-0")).toBe(false);
    expect(isValidReportDateInput("2026-13-01")).toBe(false);
    expect(isValidReportDateInput("2026-08-06")).toBe(false);
    expect(reportDateFieldError("2026-13-0")).toBe(REPORT_DATE_ERROR);
  });

  it("accepts valid ISO dates on/after earliest", () => {
    expect(isValidReportDateInput("2026-08-07")).toBe(true);
    expect(areReportDatesReady("2026-08-07", "2026-12-09")).toBe(true);
    expect(areReportDatesReady("2026-12-09", "2026-08-07")).toBe(false);
  });

  it("clampReportDateToEarliest: before / equal / after min", () => {
    expect(clampReportDateToEarliest("2026-01-01")).toBe(ANALYTICS_V2_EARLIEST);
    expect(clampReportDateToEarliest("2026-08-06")).toBe(ANALYTICS_V2_EARLIEST);
    expect(clampReportDateToEarliest(ANALYTICS_V2_EARLIEST)).toBe(
      ANALYTICS_V2_EARLIEST,
    );
    expect(clampReportDateToEarliest("2026-12-09")).toBe("2026-12-09");
  });

  it("commitReportDateInput clamps before-min and errors on invalid format", () => {
    expect(commitReportDateInput("2026-01-01")).toEqual({
      ok: true,
      value: ANALYTICS_V2_EARLIEST,
    });
    expect(commitReportDateInput(ANALYTICS_V2_EARLIEST)).toEqual({
      ok: true,
      value: ANALYTICS_V2_EARLIEST,
    });
    expect(commitReportDateInput("2026-12-09")).toEqual({
      ok: true,
      value: "2026-12-09",
    });
    expect(commitReportDateInput("2026-13-01")).toEqual({
      ok: false,
      error: REPORT_DATE_ERROR,
    });
    expect(commitReportDateInput("2026-08-0")).toEqual({
      ok: false,
      error: REPORT_DATE_ERROR,
    });
    expect(commitReportDateInput("not-a-date")).toEqual({
      ok: false,
      error: REPORT_DATE_ERROR,
    });
    // No error for before-min (clamped) — field error helper agrees
    expect(reportDateFieldError("2026-01-01")).toBeNull();
  });
});

describe("truncation skips zero-fill", () => {
  it("does not invent empty period rows when truncated", () => {
    const result = processReportQuery(
      {
        rows: [
          { d1: "2026-08-07", d2: "/a", sessions: 4, row_sessions: 4 },
        ] as ReportRpcRow[],
        totals: { sessions: 4 },
        status: {
          clean_before_filters: 4,
          clean_after_filters: 4,
          unlinked_purchases: 0,
          refreshed_at: null,
          truncated: true,
          total_rows: 1240,
        },
      },
      baseConfig({
        dimensions: ["day", "landing_path"],
        metrics: ["sessions"],
        from: "2026-08-07",
        to: "2026-08-10",
      }),
    );
    expect(result.rows).toHaveLength(1);
    expect(result.status.total_rows).toBe(1240);
  });
});

describe("localStorage panel flags (after mount)", () => {
  const store = new Map<string, string>();

  beforeEach(() => {
    store.clear();
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => {
          store.set(k, v);
        },
        removeItem: (k: string) => {
          store.delete(k);
        },
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("reads false before any write; persists hide flags", () => {
    expect(readLocalStorageFlag(ADMIN_NAV_HIDDEN_KEY)).toBe(false);
    expect(readLocalStorageFlag(ADMIN_REPORT_PANEL_HIDDEN_KEY)).toBe(false);
    writeLocalStorageFlag(ADMIN_NAV_HIDDEN_KEY, true);
    writeLocalStorageFlag(ADMIN_REPORT_PANEL_HIDDEN_KEY, true);
    expect(readLocalStorageFlag(ADMIN_NAV_HIDDEN_KEY)).toBe(true);
    expect(readLocalStorageFlag(ADMIN_REPORT_PANEL_HIDDEN_KEY)).toBe(true);
    writeLocalStorageFlag(ADMIN_NAV_HIDDEN_KEY, false);
    expect(readLocalStorageFlag(ADMIN_NAV_HIDDEN_KEY)).toBe(false);
  });
});

describe("dimensionChipLabel / formatDimsMetricsSummary", () => {
  it("gives every allowed dimension a non-empty chip label", () => {
    for (const key of REPORT_DIMENSIONS) {
      const label = dimensionChipLabel(key);
      expect(label.trim().length).toBeGreaterThan(0);
      expect(label).not.toBe("×");
      expect(label).not.toContain("×");
    }
  });

  it("labels landing_path / landing_page as Landningssida", () => {
    expect(dimensionChipLabel("landing_path")).toBe("Landningssida");
    expect(dimensionChipLabel("landing_page")).toBe("Landningssida");
    expect(dimensionChipLabel("country")).toBe("Land");
    expect(dimensionChipLabel("referrer_domain")).toBe("Hänvisande domän");
    expect(dimensionChipLabel("referrer")).toBe("Hänvisande domän");
  });

  it("summary has no stray × and lists both dimensions", () => {
    const summary = formatDimsMetricsSummary({
      dimensions: ["day", "landing_path"],
      metrics: ["sessions"],
    });
    expect(summary).toBe("Dag, Landningssida och 1 mått");
    expect(summary).not.toContain("×");

    const viaAlias = formatDimsMetricsSummary({
      dimensions: ["day", "landing_page"],
      metrics: ["sessions"],
    });
    expect(viaAlias).toBe("Dag, Landningssida och 1 mått");
    expect(viaAlias).not.toContain("×");
  });
});
