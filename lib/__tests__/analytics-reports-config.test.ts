import { describe, expect, it } from "vitest";
import {
  DEPRECATED_STRIP_WARNING,
  createDefaultReportConfig,
  parseReportConfigStrict,
  parseSavedReportConfig,
  reportConfigSchema,
  stripDeprecatedConfig,
  toRpcConfig,
} from "@/lib/analytics/v2/reports/config";

describe("reportConfigSchema", () => {
  it("defaults to senaste 30 dagarna", () => {
    const cfg = createDefaultReportConfig(new Date("2026-12-13T12:00:00Z"));
    expect(cfg.site).toBe("pact");
    expect(cfg.dimensions).toEqual(["day"]);
    expect(cfg.metrics).toEqual(["sessions"]);
    expect(cfg.datePreset).toBe("last_30");
    expect(cfg.from).toBe("2026-11-14");
    expect(cfg.to).toBe("2026-12-13");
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
    expect(rpc.dimensions).toEqual(["day"]);
  });

  it("defaults non-time sort to sessions desc", () => {
    const cfg = createDefaultReportConfig(new Date("2026-12-13T12:00:00Z"));
    const rpc = toRpcConfig({
      ...cfg,
      dimensions: ["channel"],
      sortKey: undefined,
      sortDir: undefined,
      chartType: "bar",
    });
    expect(rpc.sortKey).toBe("sessions");
    expect(rpc.sortDir).toBe("desc");
  });
});
