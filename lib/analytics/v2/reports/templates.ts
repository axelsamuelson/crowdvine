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

/** Neutral list note: gross now, net in a later PR (Axel 2026-12-13). */
export const PURCHASE_VALUE_GROSS_NOTE =
  "Delmånader märks. Visar brutto: även reservationer som senare annullerats eller återbetalats räknas. Netto läggs till snart.";

/**
 * Gross order metrics currently returned by analytics_reports_rpc.
 * Axel decided there will be gross and net; net excludes cancelled/refunded
 * and is not in the RPC yet.
 *
 * TODO(later PR, needs migration): when the RPC whitelist adds *net*
 * metrics, change this array only — e.g.
 *   ["purchases", "purchase_value_sek", "purchases_net"]
 * Do not invent net keys here; unknown metrics 400 from parseReportConfigStrict.
 * RPC still allows max 5 metrics per report.
 */
const GROSS_ORDER_METRICS = [
  "purchases",
  "purchase_value_sek",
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
      description: "Köp-sessioner, reservationer och köpvärde i kronor.",
      note: PURCHASE_VALUE_GROSS_NOTE,
      config: buildConfig(
        {
          dimensions: ["month"],
          metrics: [
            "purchase_sessions",
            ...GROSS_ORDER_METRICS,
            "conversion_rate",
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
