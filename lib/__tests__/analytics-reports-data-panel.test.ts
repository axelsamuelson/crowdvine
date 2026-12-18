import { describe, expect, it } from "vitest";
import {
  createDefaultReportConfig,
  parseReportConfigStrict,
  parseSavedReportConfig,
  REPORT_DIMENSIONS,
  REPORT_METRICS,
} from "@/lib/analytics/v2/reports/config";
import {
  assertCatalogCoversLiveKeys,
  FIELD_CATALOG,
  HIDDEN_UTM_DIMENSION_KEYS,
  liveCatalogKeys,
} from "@/lib/analytics/v2/reports/field-catalog";
import {
  canSelectDimension,
  dimensionDisableReason,
  filterCatalogBySearch,
  listPanelFields,
  toggleDimensionSelection,
  toggleMetricSelection,
} from "@/lib/analytics/v2/reports/data-panel-rules";

describe("field catalog coverage", () => {
  it("covers every allowed dimension and metric key exactly once (excl. hidden UTM)", () => {
    const coverage = assertCatalogCoversLiveKeys();
    expect(coverage.missingDimensions).toEqual([]);
    expect(coverage.extraDimensions).toEqual([]);
    expect(coverage.missingMetrics).toEqual([]);
    expect(coverage.extraMetrics).toEqual([]);

    const dims = liveCatalogKeys("dimension");
    const mets = liveCatalogKeys("metric");
    expect(new Set(dims).size).toBe(dims.length);
    expect(new Set(mets).size).toBe(mets.length);
    expect(dims.sort()).toEqual([...REPORT_DIMENSIONS].sort());
    expect(mets.sort()).toEqual([...REPORT_METRICS].sort());
  });

  it("marks UTM dimensions as hidden and excludes them from the panel list", () => {
    for (const key of HIDDEN_UTM_DIMENSION_KEYS) {
      const entry = FIELD_CATALOG.find((f) => f.key === key);
      expect(entry?.hidden).toBe(true);
    }
    const listed = listPanelFields({
      kind: "dimension",
      categoryId: "all",
      search: "",
      includeComingSoon: true,
    });
    for (const key of HIDDEN_UTM_DIMENSION_KEYS) {
      expect(listed.some((f) => f.key === key)).toBe(false);
    }
  });

  it("Ordrar metrics follow Axel order with brutto/netto and no amber copy", () => {
    const order = listPanelFields({
      kind: "metric",
      categoryId: "met_orders",
      search: "",
    }).map((f) => f.key);
    expect(order).toEqual([
      "purchase_sessions",
      "conversion_rate",
      "purchases",
      "purchases_net",
      "purchase_value_sek",
      "purchase_value_net_sek",
    ]);
    for (const f of listPanelFields({
      kind: "metric",
      categoryId: "met_orders",
      search: "",
    })) {
      expect(f.description.toLowerCase()).not.toMatch(/amber|väntar på axels/);
      expect(f.description).not.toMatch(/Definitionen väntar/);
    }
  });
});

describe("data panel selection rules", () => {
  it("caps dimensions at 2", () => {
    const r = toggleDimensionSelection(["day", "channel"], "device");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe("max");
    expect(canSelectDimension(["day", "channel"], "device")).toBe(false);
  });

  it("allows only one time dimension", () => {
    expect(dimensionDisableReason(["week"], "day")).toBe("time");
    expect(dimensionDisableReason(["week"], "month")).toBe("time");
    const r = toggleDimensionSelection(["week"], "day");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe("time");
  });

  it("locks the last metric so it cannot be unchecked", () => {
    const r = toggleMetricSelection(
      { metrics: ["sessions"], sortKey: "sessions", sortDir: "desc" },
      "sessions",
    );
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe("last_locked");
  });

  it("caps metrics at 5", () => {
    const r = toggleMetricSelection(
      {
        metrics: [
          "sessions",
          "visitors",
          "engaged",
          "page_views",
          "plp_sessions",
        ],
        sortKey: "sessions",
        sortDir: "desc",
      },
      "pdp_sessions",
    );
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe("max");
  });

  it("rejects Snart / coming-soon fields", () => {
    const dim = toggleDimensionSelection(["day"], "fulfillment_channel");
    expect(dim.ok).toBe(false);
    if (!dim.ok) expect(dim.reason).toBe("coming_soon");

    const met = toggleMetricSelection(
      { metrics: ["sessions"], sortKey: "sessions", sortDir: "desc" },
      "product_metric",
    );
    expect(met.ok).toBe(false);
    if (!met.ok) expect(met.reason).toBe("coming_soon");
  });

  it("filters fields by search", () => {
    const all = listPanelFields({
      kind: "metric",
      categoryId: "all",
      search: "",
      includeComingSoon: false,
    });
    const filtered = filterCatalogBySearch(all, "engagemang");
    expect(filtered.map((f) => f.key)).toContain("engagement_rate");
    expect(filtered.every((f) => f.label.toLowerCase().includes("engagemang") || f.description.toLowerCase().includes("engagemang"))).toBe(true);
  });
});

describe("report description round-trip", () => {
  const now = new Date("2026-12-13T12:00:00Z");

  it("accepts description in parseReportConfigStrict (no HTTP 400)", () => {
    const base = createDefaultReportConfig(now);
    const r = parseReportConfigStrict(
      { ...base, description: "Trafik per kanal sedan augusti" },
      now,
    );
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.config.description).toBe("Trafik per kanal sedan augusti");
    }
  });

  it("keeps description through parseSavedReportConfig (save → load)", () => {
    const base = createDefaultReportConfig(now);
    const saved = {
      ...base,
      description: "Köptratt med netto-reservationer",
    };
    const loaded = parseSavedReportConfig(saved, now);
    expect(loaded.ok).toBe(true);
    if (loaded.ok) {
      expect(loaded.config.description).toBe(
        "Köptratt med netto-reservationer",
      );
    }
  });

  it("does not drop description when stripping unknown dims", () => {
    const loaded = parseSavedReportConfig(
      {
        site: "pact",
        datePreset: "custom",
        from: "2026-08-07",
        to: "2026-08-14",
        dimensions: ["day", "legacy_dim"],
        metrics: ["sessions"],
        invited: "include",
        market: "all",
        description: "Behålls efter strip",
      },
      now,
    );
    expect(loaded.ok).toBe(true);
    if (loaded.ok) {
      expect(loaded.config.description).toBe("Behålls efter strip");
      expect(loaded.config.dimensions).toEqual(["day"]);
    }
  });
});
