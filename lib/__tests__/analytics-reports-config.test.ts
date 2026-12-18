import { describe, expect, it } from "vitest";
import {
  DEPRECATED_STRIP_WARNING,
  applyMetricToggle,
  createDefaultReportConfig,
  parseReportConfigStrict,
  parseSavedReportConfig,
  refreshRelativeDates,
  reportConfigSchema,
  stripDeprecatedConfig,
  toRpcConfig,
  withSortDefaults,
} from "@/lib/analytics/v2/reports/config";

describe("reportConfigSchema", () => {
  it("defaults to senaste 30 dagarna with Vecka (≥ 28 days)", () => {
    const cfg = createDefaultReportConfig(new Date("2026-12-13T12:00:00Z"));
    expect(cfg.site).toBe("pact");
    expect(cfg.dimensions).toEqual(["week"]);
    expect(cfg.metrics).toEqual(["sessions"]);
    expect(cfg.datePreset).toBe("last_30");
    expect(cfg.from).toBe("2026-11-14");
    expect(cfg.to).toBe("2026-12-13");
    expect(cfg.sortKey).toBe("week");
    expect(cfg.chartType).toBe("line");
  });

  it("rejects unknown dimension", () => {
    const r = reportConfigSchema.safeParse({
      site: "pact",
      from: "2026-08-07",
      to: "2026-08-14",
      dimensions: ["utm_source"],
      metrics: ["sessions"],
    });
    expect(r.success).toBe(false);
  });

  it("rejects unknown metric", () => {
    const r = reportConfigSchema.safeParse({
      site: "pact",
      from: "2026-08-07",
      to: "2026-08-14",
      dimensions: ["day"],
      metrics: ["revenue_usd"],
    });
    expect(r.success).toBe(false);
  });

  it("rejects more than 2 dimensions", () => {
    const r = reportConfigSchema.safeParse({
      site: "pact",
      from: "2026-08-07",
      to: "2026-08-14",
      dimensions: ["day", "channel", "device"],
      metrics: ["sessions"],
    });
    expect(r.success).toBe(false);
  });

  it("rejects more than 5 metrics", () => {
    const r = reportConfigSchema.safeParse({
      site: "pact",
      from: "2026-08-07",
      to: "2026-08-14",
      dimensions: ["day"],
      metrics: [
        "sessions",
        "visitors",
        "engaged",
        "page_views",
        "plp_sessions",
        "pdp_sessions",
      ],
    });
    expect(r.success).toBe(false);
  });

  it("rejects duplicate dimensions and metrics", () => {
    const dims = reportConfigSchema.safeParse({
      site: "pact",
      from: "2026-08-07",
      to: "2026-08-14",
      dimensions: ["channel", "channel"],
      metrics: ["sessions"],
    });
    expect(dims.success).toBe(false);

    const mets = reportConfigSchema.safeParse({
      site: "pact",
      from: "2026-08-07",
      to: "2026-08-14",
      dimensions: ["day"],
      metrics: ["sessions", "sessions"],
    });
    expect(mets.success).toBe(false);
  });

  it("rejects two time dimensions", () => {
    const r = reportConfigSchema.safeParse({
      site: "pact",
      from: "2026-08-07",
      to: "2026-08-14",
      dimensions: ["day", "week"],
      metrics: ["sessions"],
    });
    expect(r.success).toBe(false);
  });

  it("rejects from before 2026-08-07", () => {
    const r = reportConfigSchema.safeParse({
      site: "pact",
      from: "2026-08-01",
      to: "2026-08-14",
      dimensions: ["day"],
      metrics: ["sessions"],
    });
    expect(r.success).toBe(false);
  });
});

describe("parseReportConfigStrict (HTTP 400 path)", () => {
  it("rejects unknown dimension even alongside valid ones", () => {
    const r = parseReportConfigStrict({
      site: "pact",
      datePreset: "custom",
      from: "2026-08-07",
      to: "2026-08-14",
      dimensions: ["day", "is_returning_visitor"],
      metrics: ["sessions"],
      invited: "include",
      market: "all",
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/unknown dimension/i);
  });

  it("rejects unknown metric even alongside valid ones", () => {
    const r = parseReportConfigStrict({
      site: "pact",
      datePreset: "custom",
      from: "2026-08-07",
      to: "2026-08-14",
      dimensions: ["day"],
      metrics: ["sessions", "legacy_bounce"],
      invited: "include",
      market: "all",
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/unknown metric/i);
  });
});

describe("parseSavedReportConfig / graceful strip", () => {
  it("strips unknown dimension and metric with Swedish warning", () => {
    const { config, warnings } = stripDeprecatedConfig({
      site: "pact",
      from: "2026-08-07",
      to: "2026-08-14",
      dimensions: ["day", "is_returning_visitor"],
      metrics: ["sessions", "legacy_bounce"],
    });
    expect(config.dimensions).toEqual(["day"]);
    expect(config.metrics).toEqual(["sessions"]);
    expect(warnings).toEqual([DEPRECATED_STRIP_WARNING]);
  });

  it("succeeds after strip for already-saved configs", () => {
    const r = parseSavedReportConfig({
      site: "pact",
      datePreset: "custom",
      from: "2026-08-07",
      to: "2026-08-14",
      dimensions: ["channel", "product"],
      metrics: ["sessions", "utm_clicks"],
      invited: "include",
      market: "all",
    });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.config.dimensions).toEqual(["channel"]);
      expect(r.config.metrics).toEqual(["sessions"]);
      expect(r.warnings).toContain(DEPRECATED_STRIP_WARNING);
    }
  });
});

describe("toRpcConfig", () => {
  it("maps sort on dimension 1 to d1", () => {
    const cfg = createDefaultReportConfig(new Date("2026-12-13T12:00:00Z"));
    const rpc = toRpcConfig(cfg);
    expect(rpc.sortKey).toBe("d1");
    expect(rpc.sortDir).toBe("asc");
    expect(rpc.dimensions).toEqual(["week"]);
  });

  it("defaults non-time sort to the first chosen metric desc", () => {
    const cfg = createDefaultReportConfig(new Date("2026-12-13T12:00:00Z"));
    const rpc = toRpcConfig({
      ...cfg,
      dimensions: ["channel"],
      metrics: ["page_views", "sessions"],
      sortKey: undefined,
      sortDir: undefined,
      chartType: "bar",
    });
    expect(rpc.sortKey).toBe("page_views");
    expect(rpc.sortDir).toBe("desc");
  });
});

describe("B1 relative date presets roll forward", () => {
  const now = new Date("2026-12-13T12:00:00Z");

  it("recomputes last_30 from/to instead of using frozen saved dates", () => {
    const refreshed = refreshRelativeDates(
      {
        datePreset: "last_30" as const,
        from: "2026-09-01",
        to: "2026-09-30",
      },
      now,
    );
    expect(refreshed.from).toBe("2026-11-14");
    expect(refreshed.to).toBe("2026-12-13");
    expect(refreshed.datePreset).toBe("last_30");
  });

  it("keeps custom absolute dates", () => {
    const refreshed = refreshRelativeDates(
      {
        datePreset: "custom" as const,
        from: "2026-08-07",
        to: "2026-08-20",
      },
      now,
    );
    expect(refreshed.from).toBe("2026-08-07");
    expect(refreshed.to).toBe("2026-08-20");
  });

  it("rolls dates when loading a saved relative report", () => {
    const loaded = parseSavedReportConfig(
      {
        site: "pact",
        datePreset: "last_30",
        from: "2026-09-01",
        to: "2026-09-30",
        dimensions: ["day"],
        metrics: ["sessions"],
        invited: "include",
        market: "all",
      },
      now,
    );
    expect(loaded.ok).toBe(true);
    if (loaded.ok) {
      expect(loaded.config.from).toBe("2026-11-14");
      expect(loaded.config.to).toBe("2026-12-13");
      expect(loaded.config.datePreset).toBe("last_30");
    }
  });
});

describe("N1 default sort and metric toggle", () => {
  it("uses the first metric DESC when dim1 is not time and sort is unset", () => {
    const cfg = withSortDefaults({
      ...createDefaultReportConfig(new Date("2026-12-13T12:00:00Z")),
      dimensions: ["channel"],
      metrics: ["engaged", "sessions"],
      sortKey: undefined,
      sortDir: undefined,
      chartType: "bar",
    });
    expect(cfg.sortKey).toBe("engaged");
    expect(cfg.sortDir).toBe("desc");
  });

  it("moves sort to the first remaining metric when the sorted metric is unchecked", () => {
    const next = applyMetricToggle(
      {
        metrics: ["sessions", "engaged"],
        sortKey: "engaged",
        sortDir: "asc",
      },
      "engaged",
    );
    expect(next).toEqual({
      metrics: ["sessions"],
      sortKey: "sessions",
      sortDir: "desc",
    });
  });

  it("keeps sort when a different metric is unchecked", () => {
    const next = applyMetricToggle(
      {
        metrics: ["sessions", "engaged"],
        sortKey: "engaged",
        sortDir: "desc",
      },
      "sessions",
    );
    expect(next?.sortKey).toBe("engaged");
    expect(next?.metrics).toEqual(["engaged"]);
  });
});
