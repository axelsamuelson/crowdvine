import { describe, expect, it } from "vitest";
import {
  METRIC_DESCRIPTIONS_SV,
  METRIC_LABELS_SV,
  REPORT_METRICS,
  parseReportConfigStrict,
} from "@/lib/analytics/v2/reports/config";
import {
  filterReportList,
  metricChipLabels,
  partitionReportList,
  reportMatchesQuery,
  type ReportListEntry,
} from "@/lib/analytics/v2/reports/list-filter";
import {
  getStandardReportTemplate,
  getStandardReportTemplates,
} from "@/lib/analytics/v2/reports/templates";

const NOW = new Date("2026-12-13T12:00:00Z");

function savedEntry(
  overrides: Partial<ReportListEntry> & Pick<ReportListEntry, "id" | "name">,
): ReportListEntry {
  const templates = getStandardReportTemplates(NOW);
  return {
    kind: "saved",
    description: "",
    config: templates[0]!.config,
    ...overrides,
  };
}

describe("standard report templates", () => {
  it("defines exactly five templates with unique slugs", () => {
    const templates = getStandardReportTemplates(NOW);
    expect(templates).toHaveLength(5);
    expect(new Set(templates.map((t) => t.slug)).size).toBe(5);
  });

  it("each template is a valid ReportConfig the RPC parser accepts", () => {
    for (const t of getStandardReportTemplates(NOW)) {
      const parsed = parseReportConfigStrict(t.config, NOW);
      expect(parsed.ok, t.slug).toBe(true);
      if (parsed.ok) {
        expect(parsed.config.dimensions).toEqual(t.config.dimensions);
        expect(parsed.config.metrics).toEqual(t.config.metrics);
      }
    }
  });

  it("uses the spec dimensions, metrics, presets and chart types", () => {
    const bySlug = Object.fromEntries(
      getStandardReportTemplates(NOW).map((t) => [t.slug, t]),
    );

    expect(bySlug["trafik-per-kanal"]).toMatchObject({
      name: "Trafik per kanal",
      config: {
        dimensions: ["week", "channel"],
        metrics: ["sessions", "engagement_rate", "conversion_rate"],
        datePreset: "since_earliest",
        chartType: "line",
      },
    });

    expect(bySlug["koptratt-per-vecka"]).toMatchObject({
      name: "Köptratt per vecka",
      config: {
        dimensions: ["week"],
        metrics: [
          "plp_sessions",
          "pdp_sessions",
          "cart_sessions",
          "checkout_sessions",
          "purchase_sessions",
        ],
        datePreset: "since_earliest",
        chartType: "line",
      },
    });

    expect(bySlug["landningssidor"]).toMatchObject({
      name: "Landningssidor",
      config: {
        dimensions: ["landing_path"],
        metrics: [
          "sessions",
          "bounce_rate",
          "cart_sessions",
          "conversion_rate",
        ],
        datePreset: "last_28",
        chartType: "bar_horizontal",
      },
    });

    expect(bySlug["marknad-och-enhet"]).toMatchObject({
      name: "Marknad och enhet",
      config: {
        dimensions: ["market", "device"],
        metrics: ["sessions", "engagement_rate", "purchase_sessions"],
        datePreset: "since_earliest",
        chartType: "bar",
      },
    });

    expect(bySlug["kop-och-ordervarde-per-manad"]).toMatchObject({
      name: "Köp och ordervärde per månad",
      config: {
        dimensions: ["month"],
        metrics: [
          "purchase_sessions",
          "purchases",
          "purchases_net",
          "purchase_value_sek",
          "purchase_value_net_sek",
        ],
        datePreset: "since_earliest",
        chartType: "bar",
      },
    });
    expect(bySlug["kop-och-ordervarde-per-manad"]?.description).toBe(
      "Köp-sessioner, reservationer och köpvärde per månad (brutto och netto).",
    );
    expect(bySlug["kop-och-ordervarde-per-manad"]?.note).toBeUndefined();
    expect(bySlug["kop-och-ordervarde-per-manad"]?.config.metrics).toHaveLength(
      5,
    );
  });

  it("looks up a template by slug and ignores unknown slugs", () => {
    expect(getStandardReportTemplate("trafik-per-kanal", NOW)?.name).toBe(
      "Trafik per kanal",
    );
    expect(getStandardReportTemplate("finns-inte", NOW)).toBeUndefined();
  });

  it("includes brutto and netto order metrics from the catalog", () => {
    const monthly = getStandardReportTemplate(
      "kop-och-ordervarde-per-manad",
      NOW,
    );
    expect(monthly).toBeDefined();
    const metrics = monthly!.config.metrics;
    expect(metrics).toContain("purchases");
    expect(metrics).toContain("purchases_net");
    expect(metrics).toContain("purchase_value_sek");
    expect(metrics).toContain("purchase_value_net_sek");
    const allowed = new Set<string>(REPORT_METRICS);
    for (const t of getStandardReportTemplates(NOW)) {
      for (const m of t.config.metrics) {
        expect(allowed.has(m), `${t.slug} metric ${m}`).toBe(true);
      }
      expect(t.config.metrics.length).toBeLessThanOrEqual(5);
    }
  });

  it("registers brutto/netto labels and field descriptions", () => {
    expect(METRIC_LABELS_SV.purchases).toBe(
      "Slutförda reservationer (brutto)",
    );
    expect(METRIC_LABELS_SV.purchases_net).toBe(
      "Slutförda reservationer (netto)",
    );
    expect(METRIC_LABELS_SV.purchase_value_sek).toBe("Köpvärde brutto (SEK)");
    expect(METRIC_LABELS_SV.purchase_value_net_sek).toBe(
      "Köpvärde netto (SEK)",
    );
    expect(METRIC_DESCRIPTIONS_SV.purchases).toBe(
      "Alla slutförda reservationer, även de som senare annullerats eller återbetalats.",
    );
    expect(METRIC_DESCRIPTIONS_SV.purchases_net).toBe(
      "Slutförda reservationer minus annullerade och återbetalda. Räknas på reservationens datum, så tidigare perioder kan ändras om en reservation annulleras eller återbetalas senare.",
    );
    expect(METRIC_DESCRIPTIONS_SV.purchase_value_sek).toBe(
      "Köpvärde för alla slutförda reservationer, före annulleringar och återbetalningar.",
    );
    expect(METRIC_DESCRIPTIONS_SV.purchase_value_net_sek).toBe(
      "Köpvärde för slutförda reservationer som inte annullerats eller återbetalats. Delvis återbetalda räknas som helt återbetalda. Räknas på reservationens datum, så tidigare perioder kan ändras.",
    );
    for (const m of REPORT_METRICS) {
      expect(METRIC_LABELS_SV[m].length).toBeGreaterThan(0);
      expect(METRIC_DESCRIPTIONS_SV[m].length).toBeGreaterThan(0);
    }
  });
});

describe("report list filter Alla / Standard / Mina + search", () => {
  const templates = getStandardReportTemplates(NOW);
  const entries: ReportListEntry[] = [
    ...templates.map((t) => ({
      kind: "standard" as const,
      id: t.slug,
      name: t.name,
      description: t.description,
      note: t.note,
      config: t.config,
    })),
    savedEntry({
      id: "saved-1",
      name: "Mobil vs dator i kassan",
      description: "Enhet i kassan",
      config: {
        ...templates[0]!.config,
        dimensions: ["device"],
        metrics: ["sessions", "checkout_sessions", "purchase_sessions"],
      },
    }),
    savedEntry({
      id: "saved-2",
      name: "Kampanjvecka i december",
      config: {
        ...templates[0]!.config,
        dimensions: ["day", "channel"],
        metrics: ["sessions", "conversion_rate"],
      },
    }),
  ];

  it("Alla returns templates and saved reports", () => {
    const result = filterReportList(entries, "all", "");
    expect(result).toHaveLength(7);
    const { standard, mine } = partitionReportList(result);
    expect(standard).toHaveLength(5);
    expect(mine).toHaveLength(2);
  });

  it("Standard returns only templates", () => {
    const result = filterReportList(entries, "standard", "");
    expect(result.every((e) => e.kind === "standard")).toBe(true);
    expect(result).toHaveLength(5);
  });

  it("Mina returns only saved reports", () => {
    const result = filterReportList(entries, "mine", "");
    expect(result.map((e) => e.name)).toEqual([
      "Mobil vs dator i kassan",
      "Kampanjvecka i december",
    ]);
  });

  it("search matches name, description, dimension and metric labels", () => {
    expect(
      filterReportList(entries, "all", "landningssidor").map((e) => e.name),
    ).toEqual(["Landningssidor"]);

    expect(
      filterReportList(entries, "all", "produktlista").map((e) => e.name),
    ).toEqual(["Köptratt per vecka"]);

    expect(
      filterReportList(entries, "all", "hänvisande").map((e) => e.name),
    ).toEqual([]);

    const byLanding = filterReportList(entries, "all", "landningssida");
    expect(byLanding.map((e) => e.name)).toEqual(["Landningssidor"]);

    const byMetric = filterReportList(entries, "all", "köpvärde");
    expect(byMetric.map((e) => e.name)).toEqual([
      "Köp och ordervärde per månad",
    ]);

    const mineSearch = filterReportList(entries, "mine", "kampanj");
    expect(mineSearch.map((e) => e.name)).toEqual(["Kampanjvecka i december"]);
  });

  it("search is case-insensitive and ignores extra whitespace", () => {
    expect(reportMatchesQuery(entries[0]!, "  TRAFIK  ")).toBe(true);
    expect(filterReportList(entries, "all", "   ")).toHaveLength(7);
  });

  it("metric chips show at most 3 labels plus remainder", () => {
    expect(metricChipLabels(["sessions", "bounce_rate"], 3)).toEqual({
      shown: ["Besök", "Avvisningsfrekvens"],
      extra: 0,
    });
    expect(
      metricChipLabels(
        [
          "plp_sessions",
          "pdp_sessions",
          "cart_sessions",
          "checkout_sessions",
          "purchase_sessions",
        ],
        3,
      ),
    ).toEqual({
      shown: ["Såg produktlista", "Såg produktsida", "Lade i varukorg"],
      extra: 2,
    });
  });

  it("list chips use short labels for order metrics; full labels elsewhere", () => {
    expect(
      metricChipLabels(
        [
          "purchase_sessions",
          "purchases",
          "purchases_net",
          "purchase_value_sek",
          "purchase_value_net_sek",
        ],
        3,
      ),
    ).toEqual({
      shown: [
        "Köp-sessioner",
        "Reservationer brutto",
        "Reservationer netto",
      ],
      extra: 2,
    });
    expect(METRIC_LABELS_SV.purchases).toBe(
      "Slutförda reservationer (brutto)",
    );
    expect(METRIC_LABELS_SV.purchase_value_net_sek).toBe(
      "Köpvärde netto (SEK)",
    );
  });
});
