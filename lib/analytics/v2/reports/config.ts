/**
 * Analytics Rapporter — Zod config schema, catalogs, defaults, deprecate strip.
 */

import { z } from "zod";
import {
  ANALYTICS_V2_EARLIEST,
  defaultDateRange,
} from "@/lib/analytics/v2/filters";
import { defaultTimeDimensionForRange } from "@/lib/analytics/v2/reports/default-grouping";

export const REPORT_DIMENSIONS = [
  "day",
  "week",
  "month",
  "channel",
  "device",
  "country",
  "market",
  "landing_type",
  "landing_path",
  "language",
  "referrer_domain",
] as const;

export const REPORT_METRICS = [
  "sessions",
  "visitors",
  "page_views",
  "engaged",
  "engagement_rate",
  "bounce_rate",
  "plp_sessions",
  "pdp_sessions",
  "cart_sessions",
  "checkout_sessions",
  "purchase_sessions",
  "purchases",
  "purchases_net",
  "purchase_value_sek",
  "purchase_value_net_sek",
  "conversion_rate",
  "median_duration_s",
] as const;

export const TIME_DIMENSIONS = ["day", "week", "month"] as const;
export const HIGH_CARDINALITY_DIMENSIONS = [
  "landing_path",
  "referrer_domain",
  "country",
] as const;

export type ReportDimension = (typeof REPORT_DIMENSIONS)[number];
export type ReportMetric = (typeof REPORT_METRICS)[number];
export type ReportChartType = "line" | "bar" | "bar_horizontal";
export type ReportDatePreset = "last_28" | "last_30" | "since_earliest" | "custom";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export const DIMENSION_LABELS_SV: Record<ReportDimension, string> = {
  day: "Dag",
  week: "Vecka",
  month: "Månad",
  channel: "Kanal",
  device: "Enhet",
  country: "Land",
  market: "Marknad",
  landing_type: "Landningstyp",
  landing_path: "Landningssida",
  language: "Språk",
  referrer_domain: "Hänvisande domän",
};

export const METRIC_LABELS_SV: Record<ReportMetric, string> = {
  sessions: "Besök",
  visitors: "Unika besökare",
  page_views: "Sidvisningar",
  engaged: "Engagerade besök",
  engagement_rate: "Engagemangsgrad",
  bounce_rate: "Avvisningsfrekvens",
  plp_sessions: "Såg produktlista",
  pdp_sessions: "Såg produktsida",
  cart_sessions: "Lade i varukorg",
  checkout_sessions: "Påbörjade kassan",
  purchase_sessions: "Köp-sessioner",
  purchases: "Slutförda reservationer (brutto)",
  purchases_net: "Slutförda reservationer (netto)",
  purchase_value_sek: "Köpvärde brutto (SEK)",
  purchase_value_net_sek: "Köpvärde netto (SEK)",
  conversion_rate: "Konvertering",
  median_duration_s: "Median sessionstid",
};

/**
 * Short labels for metric chips (list + data card).
 * Full METRIC_LABELS_SV stays for table headers, data panel, CSV, etc.
 */
export const METRIC_CHIP_LABELS_SV: Partial<Record<ReportMetric, string>> = {
  purchases: "Reservationer brutto",
  purchases_net: "Reservationer netto",
  purchase_value_sek: "Köpvärde brutto",
  purchase_value_net_sek: "Köpvärde netto",
};

export function metricChipLabel(metric: string): string {
  const key = metric as ReportMetric;
  return METRIC_CHIP_LABELS_SV[key] ?? METRIC_LABELS_SV[key] ?? metric;
}

/** Common aliases from older configs / mocks → live ReportDimension keys. */
export const DIMENSION_KEY_ALIASES: Record<string, ReportDimension> = {
  landing_page: "landing_path",
  referrer: "referrer_domain",
};

export function resolveReportDimension(
  key: string,
): ReportDimension | null {
  if ((REPORT_DIMENSIONS as readonly string[]).includes(key)) {
    return key as ReportDimension;
  }
  return DIMENSION_KEY_ALIASES[key] ?? null;
}

/**
 * Short Swedish chip / summary label for a dimension key.
 * Resolves aliases (e.g. landing_page → Landningssida) via the field catalog labels.
 */
export function dimensionChipLabel(key: string): string {
  const resolved = resolveReportDimension(key);
  if (resolved) return DIMENSION_LABELS_SV[resolved];
  return key;
}

/** Side-panel / data-card summary: "Dag, Landningssida och 1 mått". */
export function formatDimsMetricsSummary(config: {
  dimensions: readonly string[];
  metrics: readonly string[];
}): string {
  const dims = config.dimensions
    .map((d) => dimensionChipLabel(d))
    .filter((label) => label.length > 0);
  const dimPart = dims.join(", ");
  const n = config.metrics.length;
  return dimPart ? `${dimPart} och ${n} mått` : `${n} mått`;
}

/** Field descriptions for the metric catalog (Lägg till data / tooltips). */
export const METRIC_DESCRIPTIONS_SV: Record<ReportMetric, string> = {
  sessions: "Antal rena besök (sessioner) efter botfilter.",
  visitors: "Unika besökare bland rena sessioner.",
  page_views: "Sidvisningar i rena sessioner.",
  engaged: "Besök som räknas som engagerade.",
  engagement_rate: "Andel engagerade besök.",
  bounce_rate: "Andel besök som inte är engagerade.",
  plp_sessions: "Besök som nådde produktlistan.",
  pdp_sessions: "Besök som nådde en produktsida.",
  cart_sessions: "Besök där någon lade till vin.",
  checkout_sessions: "Besök som öppnade kassan.",
  purchase_sessions: "Besök med minst en kopplad slutförd reservation.",
  purchases:
    "Alla slutförda reservationer, även de som senare annullerats eller återbetalats.",
  purchases_net:
    "Slutförda reservationer minus annullerade och återbetalda. Räknas på reservationens datum, så tidigare perioder kan ändras om en reservation annulleras eller återbetalas senare.",
  purchase_value_sek:
    "Köpvärde för alla slutförda reservationer, före annulleringar och återbetalningar.",
  purchase_value_net_sek:
    "Köpvärde för slutförda reservationer som inte annullerats eller återbetalats. Delvis återbetalda räknas som helt återbetalda. Räknas på reservationens datum, så tidigare perioder kan ändras.",
  conversion_rate: "Andel besök med minst en kopplad slutförd reservation.",
  median_duration_s: "Median sessionstid i sekunder.",
};

const RATE_METRICS = new Set<ReportMetric>([
  "engagement_rate",
  "bounce_rate",
  "conversion_rate",
]);

export function isRateMetric(m: string): boolean {
  return RATE_METRICS.has(m as ReportMetric);
}

export function isTimeDimension(d: string): boolean {
  return (TIME_DIMENSIONS as readonly string[]).includes(d);
}

export function isHighCardinalityDimension(d: string): boolean {
  return (HIGH_CARDINALITY_DIMENSIONS as readonly string[]).includes(d);
}

export function defaultChartType(dim1: ReportDimension): ReportChartType {
  if (isTimeDimension(dim1)) return "line";
  if (dim1 === "landing_path" || dim1 === "referrer_domain") {
    return "bar_horizontal";
  }
  return "bar";
}

function uniqueStrings(arr: string[]): boolean {
  return new Set(arr).size === arr.length;
}

const dimEnum = z.enum(REPORT_DIMENSIONS);
const metricEnum = z.enum(REPORT_METRICS);

export const reportConfigSchema = z
  .object({
    site: z.enum(["pact", "dirtywine"]),
    datePreset: z
      .enum(["last_28", "last_30", "since_earliest", "custom"])
      .default("last_28"),
    from: z.string().regex(DATE_RE),
    to: z.string().regex(DATE_RE),
    dimensions: z.array(dimEnum).min(1).max(2),
    metrics: z.array(metricEnum).min(1).max(5),
    market: z.string().default("all"),
    country: z.string().nullable().optional(),
    channel: z.string().nullable().optional(),
    device: z
      .enum(["mobile", "desktop", "tablet"])
      .nullable()
      .optional(),
    invited: z.enum(["include", "exclude", "only"]).default("include"),
    sortKey: z.string().optional(),
    sortDir: z.enum(["asc", "desc"]).optional(),
    chartType: z.enum(["line", "bar", "bar_horizontal"]).optional(),
    /** Optional report blurb shown under the title in the builder (no DB column). */
    description: z.string().max(500).optional(),
  })
  .superRefine((val, ctx) => {
    if (!uniqueStrings(val.dimensions)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Duplicate dimensions",
        path: ["dimensions"],
      });
    }
    if (!uniqueStrings(val.metrics)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Duplicate metrics",
        path: ["metrics"],
      });
    }
    const timeCount = val.dimensions.filter(isTimeDimension).length;
    if (timeCount > 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "At most one time dimension",
        path: ["dimensions"],
      });
    }
    if (val.from < ANALYTICS_V2_EARLIEST) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `from must be >= ${ANALYTICS_V2_EARLIEST}`,
        path: ["from"],
      });
    }
    if (val.to < ANALYTICS_V2_EARLIEST) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `to must be >= ${ANALYTICS_V2_EARLIEST}`,
        path: ["to"],
      });
    }
    if (val.from > val.to) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "from must be <= to",
        path: ["from"],
      });
    }
  });

export type ReportConfig = z.infer<typeof reportConfigSchema>;

export const DEPRECATED_STRIP_WARNING =
  "Rapporten använder ett val som inte längre stöds";

/** Strip unknown/deprecated dim/metric keys; return warnings (Swedish). */
export function stripDeprecatedConfig(raw: unknown): {
  config: Partial<ReportConfig> & Record<string, unknown>;
  warnings: string[];
} {
  const warnings: string[] = [];
  const obj =
    raw && typeof raw === "object" ? { ...(raw as Record<string, unknown>) } : {};

  if (Array.isArray(obj.dimensions)) {
    const kept: string[] = [];
    for (const d of obj.dimensions) {
      if (typeof d === "string" && (REPORT_DIMENSIONS as readonly string[]).includes(d)) {
        kept.push(d);
      } else {
        warnings.push(DEPRECATED_STRIP_WARNING);
      }
    }
    obj.dimensions = kept;
  }

  if (Array.isArray(obj.metrics)) {
    const kept: string[] = [];
    for (const m of obj.metrics) {
      if (typeof m === "string" && (REPORT_METRICS as readonly string[]).includes(m)) {
        kept.push(m);
      } else {
        warnings.push(DEPRECATED_STRIP_WARNING);
      }
    }
    obj.metrics = kept;
  }

  return {
    config: obj,
    warnings: [...new Set(warnings)],
  };
}

export function resolveDateRange(
  preset: ReportDatePreset,
  from?: string,
  to?: string,
  now: Date | number = Date.now(),
): { from: string; to: string; datePreset: ReportDatePreset } {
  if (preset === "last_28") {
    const r = defaultDateRange(28, now);
    return { ...r, datePreset: "last_28" };
  }
  if (preset === "last_30") {
    const r = defaultDateRange(30, now);
    return { ...r, datePreset: "last_30" };
  }
  if (preset === "since_earliest") {
    const r = defaultDateRange(28, now);
    return { from: ANALYTICS_V2_EARLIEST, to: r.to, datePreset: "since_earliest" };
  }
  let f = from && DATE_RE.test(from) ? from : ANALYTICS_V2_EARLIEST;
  let t = to && DATE_RE.test(to) ? to : defaultDateRange(28, now).to;
  if (f < ANALYTICS_V2_EARLIEST) f = ANALYTICS_V2_EARLIEST;
  if (t < ANALYTICS_V2_EARLIEST) t = ANALYTICS_V2_EARLIEST;
  if (f > t) {
    const tmp = f;
    f = t;
    t = tmp;
  }
  return { from: f, to: t, datePreset: "custom" };
}

const RELATIVE_PRESETS = new Set<ReportDatePreset>([
  "last_28",
  "last_30",
  "since_earliest",
]);

export function isRelativeDatePreset(
  preset: string | null | undefined,
): preset is Exclude<ReportDatePreset, "custom"> {
  return RELATIVE_PRESETS.has(preset as ReportDatePreset);
}

/**
 * Recompute from/to for a relative preset against Stockholm "today".
 * Custom ranges keep the saved absolute dates.
 */
export function refreshRelativeDates<T extends { datePreset?: string; from: string; to: string }>(
  config: T,
  now: Date | number = Date.now(),
): T {
  if (!isRelativeDatePreset(config.datePreset)) return config;
  const range = resolveDateRange(config.datePreset, undefined, undefined, now);
  return { ...config, ...range };
}

export function createDefaultReportConfig(
  now: Date | number = Date.now(),
): ReportConfig {
  const range = resolveDateRange("last_30", undefined, undefined, now);
  const timeDim = defaultTimeDimensionForRange(range.from, range.to);
  const dimensions: ReportDimension[] = [timeDim];
  const metrics: ReportMetric[] = ["sessions"];
  return reportConfigSchema.parse({
    site: "pact",
    datePreset: range.datePreset,
    from: range.from,
    to: range.to,
    dimensions,
    metrics,
    market: "all",
    invited: "include",
    sortKey: timeDim,
    sortDir: "asc",
    chartType: "line",
  });
}

/** Normalize sort defaults: time dim → asc on dim1; else first metric DESC. */
export function withSortDefaults(config: ReportConfig): ReportConfig {
  const dim1 = config.dimensions[0]!;
  let sortKey = config.sortKey;
  let sortDir = config.sortDir;
  if (!sortKey) {
    if (isTimeDimension(dim1)) {
      sortKey = dim1;
      sortDir = sortDir ?? "asc";
    } else {
      sortKey = config.metrics[0]!;
      sortDir = sortDir ?? "desc";
    }
  }
  if (!sortDir) {
    sortDir = isTimeDimension(dim1) && sortKey === dim1 ? "asc" : "desc";
  }
  const chartType = config.chartType ?? defaultChartType(dim1);
  return { ...config, sortKey, sortDir, chartType };
}

/**
 * Toggle a metric (1–5). If the unchecked metric was the sort key, fall back
 * to the first remaining metric DESC so the table never sorts a hidden column.
 */
export function applyMetricToggle(
  config: Pick<ReportConfig, "metrics" | "sortKey" | "sortDir">,
  metric: ReportMetric,
): Pick<ReportConfig, "metrics" | "sortKey" | "sortDir"> | null {
  const has = config.metrics.includes(metric);
  let metrics: ReportMetric[];
  if (has) {
    if (config.metrics.length <= 1) return null;
    metrics = config.metrics.filter((x) => x !== metric);
  } else {
    if (config.metrics.length >= 5) return null;
    metrics = [...config.metrics, metric];
  }
  let sortKey = config.sortKey;
  let sortDir = config.sortDir;
  if (has && sortKey === metric) {
    sortKey = metrics[0]!;
    sortDir = "desc";
  }
  return { metrics, sortKey, sortDir };
}

/** Payload for analytics_reports_rpc (absolute dates + whitelist keys only). */
export function toRpcConfig(config: ReportConfig): Record<string, unknown> {
  const c = withSortDefaults(config);
  const sortKey =
    c.sortKey === c.dimensions[0] || c.sortKey === "d1"
      ? "d1"
      : c.sortKey;
  return {
    site: c.site,
    from: c.from,
    to: c.to,
    dimensions: c.dimensions,
    metrics: c.metrics,
    market: c.market,
    country: c.country ?? null,
    channel: c.channel ?? null,
    device: c.device ?? null,
    invited: c.invited,
    sortKey,
    sortDir: c.sortDir,
  };
}

export function formatDimensionsLabel(dims: string[]): string {
  return dims
    .map((d) => dimensionChipLabel(d))
    .filter((label) => label.length > 0)
    .join(", ");
}

export function formatMetricsSummary(metrics: string[], max = 3): string {
  const labels = metrics.map(
    (m) => METRIC_LABELS_SV[m as ReportMetric] ?? m,
  );
  if (labels.length <= max) return labels.join(", ");
  const shown = labels.slice(0, max).join(", ");
  return `${shown} +${labels.length - max}`;
}

export function formatDateRangeLabel(config: {
  datePreset?: string;
  from: string;
  to: string;
}): string {
  if (config.datePreset === "last_28") return "Senaste 28 dagarna";
  if (config.datePreset === "last_30") return "Senaste 30 dagarna";
  if (config.datePreset === "since_earliest") return "Sedan 2026-08-07";
  return `${config.from} – ${config.to}`;
}

function hasUnknownDimOrMetric(raw: unknown): string | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  if (Array.isArray(obj.dimensions)) {
    for (const d of obj.dimensions) {
      if (
        typeof d !== "string" ||
        !(REPORT_DIMENSIONS as readonly string[]).includes(d)
      ) {
        return `Unknown dimension: ${String(d)}`;
      }
    }
  }
  if (Array.isArray(obj.metrics)) {
    for (const m of obj.metrics) {
      if (
        typeof m !== "string" ||
        !(REPORT_METRICS as readonly string[]).includes(m)
      ) {
        return `Unknown metric: ${String(m)}`;
      }
    }
  }
  return null;
}

/**
 * Strict validation for POST/PATCH/query — unknown dim/metric keys → error
 * (callers map to HTTP 400). Does not strip deprecated keys.
 */
export function parseReportConfigStrict(
  raw: unknown,
  now: Date | number = Date.now(),
):
  | { ok: true; config: ReportConfig; warnings: string[] }
  | { ok: false; error: string; warnings: string[] } {
  const unknown = hasUnknownDimOrMetric(raw);
  if (unknown) {
    return { ok: false, error: unknown, warnings: [] };
  }
  const parsed = reportConfigSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Ogiltig rapportkonfiguration",
      warnings: [],
    };
  }
  return {
    ok: true,
    config: refreshRelativeDates(withSortDefaults(parsed.data), now),
    warnings: [],
  };
}

/**
 * Graceful load of an already-saved report: strip deprecated dim/metric keys
 * and return a Swedish warning instead of failing.
 */
export function parseSavedReportConfig(
  raw: unknown,
  now: Date | number = Date.now(),
):
  | { ok: true; config: ReportConfig; warnings: string[] }
  | { ok: false; error: string; warnings: string[] } {
  const { config: stripped, warnings } = stripDeprecatedConfig(raw);
  if (
    Array.isArray(stripped.dimensions) &&
    stripped.dimensions.length === 0
  ) {
    return {
      ok: false,
      error: "Rapporten saknar giltiga dimensioner",
      warnings,
    };
  }
  if (Array.isArray(stripped.metrics) && stripped.metrics.length === 0) {
    return {
      ok: false,
      error: "Rapporten saknar giltiga metrics",
      warnings,
    };
  }
  const parsed = reportConfigSchema.safeParse(stripped);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Ogiltig rapportkonfiguration",
      warnings,
    };
  }
  return {
    ok: true,
    config: refreshRelativeDates(withSortDefaults(parsed.data), now),
    warnings,
  };
}

/** @deprecated Prefer parseReportConfigStrict or parseSavedReportConfig. */
export function parseAndValidateReportConfig(raw: unknown):
  | { ok: true; config: ReportConfig; warnings: string[] }
  | { ok: false; error: string; warnings: string[] } {
  return parseSavedReportConfig(raw);
}
