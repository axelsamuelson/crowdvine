/**
 * Built-in standard report templates (code only — no DB rows in phase 1).
 * Opening a template goes to /new?template=<slug>; Save creates a user copy.
 */

import {
  reportConfigSchema,
  resolveDateRange,
  withSortDefaults,
  type ReportConfig,
  type ReportMetric,
} from "@/lib/analytics/v2/reports/config";

/**
 * Ordrar metrics for the monthly order-value template (Axel 2026-12-13):
 * brutto + netto reservation count and purchase value.
 * RPC allows max 5 metrics per report — conversion_rate is omitted here
 * so purchase_sessions + the four Ordrar keys fit.
 */
const ORDER_VALUE_METRICS = [
  "purchases",
  "purchases_net",
  "purchase_value_sek",
  "purchase_value_net_sek",
] as const satisfies readonly ReportMetric[];

export type StandardReportTemplate = {
  slug: string;
  name: string;
  description: string;
  /** Optional second line under the description (plain text, not a warning). */
  note?: string;
  config: ReportConfig;
};

function buildConfig(
  partial: {
    dimensions: ReportConfig["dimensions"];
    metrics: ReportConfig["metrics"];
    datePreset: ReportConfig["datePreset"];
    chartType: NonNullable<ReportConfig["chartType"]>;
  },
  now: Date | number,
): ReportConfig {
  const range = resolveDateRange(
    partial.datePreset,
    undefined,
    undefined,
    now,
  );
  const parsed = reportConfigSchema.parse({
    site: "pact",
    datePreset: range.datePreset,
    from: range.from,
    to: range.to,
    dimensions: partial.dimensions,
    metrics: partial.metrics,
    market: "all",
    invited: "include",
    chartType: partial.chartType,
  });
  return withSortDefaults(parsed);
}

export function getStandardReportTemplates(
  now: Date | number = Date.now(),
): StandardReportTemplate[] {
  return [
    {
      slug: "trafik-per-kanal",
      name: "Trafik per kanal",
      description: "Besök, engagemang och konvertering per vecka och kanal.",
      config: buildConfig(
        {
          dimensions: ["week", "channel"],
          metrics: ["sessions", "engagement_rate", "conversion_rate"],
          datePreset: "since_earliest",
          chartType: "line",
        },
        now,
      ),
    },
    {
      slug: "koptratt-per-vecka",
      name: "Köptratt per vecka",
      description: "Från produktlista till köp, vecka för vecka. Visar antal.",
      config: buildConfig(
        {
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
        now,
      ),
    },
    {
      slug: "landningssidor",
      name: "Landningssidor",
      description: "Vilka sidor besökarna landar på och hur de beter sig.",
      config: buildConfig(
        {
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
        now,
      ),
    },
    {
      slug: "marknad-och-enhet",
      name: "Marknad och enhet",
      description: "Marknad och enhet: volym, engagemang och köp.",
      config: buildConfig(
        {
          dimensions: ["market", "device"],
          metrics: ["sessions", "engagement_rate", "purchase_sessions"],
          datePreset: "since_earliest",
          chartType: "bar",
        },
        now,
      ),
    },
    {
      slug: "kop-och-ordervarde-per-manad",
      name: "Köp och ordervärde per månad",
      description:
        "Köp-sessioner, reservationer och köpvärde per månad (brutto och netto).",
      config: buildConfig(
        {
          dimensions: ["month"],
          metrics: [
            "purchase_sessions",
            ...ORDER_VALUE_METRICS,
          ],
          datePreset: "since_earliest",
          chartType: "bar",
        },
        now,
      ),
    },
  ];
}

export function getStandardReportTemplate(
  slug: string,
  now: Date | number = Date.now(),
): StandardReportTemplate | undefined {
  return getStandardReportTemplates(now).find((t) => t.slug === slug);
}
