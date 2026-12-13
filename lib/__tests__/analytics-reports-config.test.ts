import { describe, expect, it } from "vitest";
import {
  DEPRECATED_STRIP_WARNING,
  createDefaultReportConfig,
  parseAndValidateReportConfig,
  reportConfigSchema,
  stripDeprecatedConfig,
  toRpcConfig,
} from "@/lib/analytics/v2/reports/config";

describe("reportConfigSchema", () => {
  it("accepts a valid default-like config", () => {
    const cfg = createDefaultReportConfig(new Date("2026-12-13T12:00:00Z"));
    expect(cfg.site).toBe("pact");
    expect(cfg.dimensions).toEqual(["day"]);
    expect(cfg.metrics).toEqual(["sessions"]);
    expect(cfg.from).toBe("2026-11-16");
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

describe("stripDeprecatedConfig / graceful degradation", () => {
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

  it("parseAndValidateReportConfig succeeds after strip", () => {
    const r = parseAndValidateReportConfig({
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
});
