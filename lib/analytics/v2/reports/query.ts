/**
 * Post-process analytics_reports_rpc results: zero-fill time buckets,
 * high-cardinality top-N + Övriga, chart series, column defs.
 */

import {
  eachDateKeyInclusive,
  stockholmWeekStartKey,
} from "@/lib/analytics/stockholm-time";
import {
  CHANNEL_LABELS_SV,
  DEVICE_LABELS_SV,
  LANDING_TYPE_LABELS_SV,
  MARKET_LABELS_SV,
  countryNameSv,
} from "@/lib/analytics/v2/labels";
import {
  DIMENSION_LABELS_SV,
  METRIC_LABELS_SV,
  isHighCardinalityDimension,
  isRateMetric,
  isTimeDimension,
  type ReportConfig,
  type ReportDimension,
  type ReportMetric,
} from "@/lib/analytics/v2/reports/config";

export type ReportRpcRow = {
  d1: string | null;
  d2?: string | null;
} & Partial<Record<ReportMetric, number | null>>;

export type ReportRpcStatus = {
  clean_before_filters: number;
  clean_after_filters: number;
  unlinked_purchases: number;
  refreshed_at: string | null;
  truncated?: boolean;
  total_rows?: number;
};

export type ReportRpcResult = {
  rows: ReportRpcRow[];
  totals: Partial<Record<ReportMetric, number | null>>;
  status: ReportRpcStatus;
};

export type ReportColumn = {
  key: string;
  label: string;
  kind: "dimension" | "metric";
  metric?: ReportMetric;
  format: "text" | "number" | "percent" | "sek" | "duration";
};

export type ReportChartSeries = {
  key: string;
  label: string;
};

export type ReportChartPoint = {
  x: string;
  label: string;
  [seriesKey: string]: string | number | null;
};

export type ReportChart = {
  type: "line" | "bar" | "bar_horizontal";
  xKey: string;
  series: ReportChartSeries[];
  points: ReportChartPoint[];
  yFormat: "number" | "percent" | "sek" | "duration";
};

const ZERO_METRICS = new Set<ReportMetric>([
  "sessions",
  "visitors",
  "page_views",
  "engaged",
  "plp_sessions",
  "pdp_sessions",
  "cart_sessions",
  "checkout_sessions",
  "purchase_sessions",
  "purchases",
  "purchase_value_sek",
]);

function emptyMetricValues(metrics: ReportMetric[]): Partial<Record<ReportMetric, number | null>> {
  const out: Partial<Record<ReportMetric, number | null>> = {};
  for (const m of metrics) {
    if (ZERO_METRICS.has(m)) out[m] = 0;
    else if (isRateMetric(m)) out[m] = null;
    else if (m === "median_duration_s") out[m] = null;
    else out[m] = 0;
  }
  return out;
}

function monthBuckets(from: string, to: string): string[] {
  const days = eachDateKeyInclusive(from, to);
  const set = new Set<string>();
  for (const d of days) set.add(d.slice(0, 7));
  return [...set].sort();
}

function weekBuckets(from: string, to: string): string[] {
  const days = eachDateKeyInclusive(from, to);
  const set = new Set<string>();
  for (const d of days) {
    const w = stockholmWeekStartKey(d);
    if (w) set.add(w);
  }
  return [...set].sort();
}

function timeBuckets(dim: ReportDimension, from: string, to: string): string[] {
  if (dim === "day") return eachDateKeyInclusive(from, to);
  if (dim === "week") return weekBuckets(from, to);
  if (dim === "month") return monthBuckets(from, to);
  return [];
}

export function dimensionValueLabel(
  dim: ReportDimension,
  value: string | null | undefined,
): string {
  if (dim === "referrer_domain" && (value == null || value === "")) {
    return "Ingen hänvisning";
  }
  if (value == null || value === "") {
    if (dim === "landing_path") return "/";
    if (dim === "country") return "Okänt land";
    return "—";
  }
  if (dim === "channel") return CHANNEL_LABELS_SV[value] ?? value;
  if (dim === "device") return DEVICE_LABELS_SV[value] ?? value;
  if (dim === "market") return MARKET_LABELS_SV[value] ?? value;
  if (dim === "country") {
    return value === "unknown" ? "Okänt land" : countryNameSv(value);
  }
  if (dim === "landing_type") {
    return (
      LANDING_TYPE_LABELS_SV[value as keyof typeof LANDING_TYPE_LABELS_SV] ??
      value
    );
  }
  if (dim === "landing_path") return value === "" ? "/" : value;
  return value;
}

/** Fill missing day/week/month buckets with zero metric rows. */
export function zeroFillTimeRows(
  rows: ReportRpcRow[],
  config: ReportConfig,
): ReportRpcRow[] {
  const dim1 = config.dimensions[0]!;
  if (!isTimeDimension(dim1) || config.dimensions.length !== 1) {
    // Only zero-fill single time dimension (dim1). For 2-dim with time, fill
    // missing time×existing-d2 combos would explode; still fill missing times
    // only when dim2 is absent.
    if (!isTimeDimension(dim1) || config.dimensions.length > 1) {
      return rows;
    }
  }

  const buckets = timeBuckets(dim1, config.from, config.to);
  const byKey = new Map<string, ReportRpcRow>();
  for (const r of rows) {
    const k = r.d1 ?? "";
    byKey.set(k, r);
  }
  const zeros = emptyMetricValues(config.metrics);
  return buckets.map((b) => {
    const existing = byKey.get(b);
    if (existing) return existing;
    return { d1: b, d2: null, ...zeros };
  });
}

function rowSortValue(row: ReportRpcRow, sortKey: string): string | number {
  if (sortKey === "d1" || sortKey === "d2") {
    return (sortKey === "d1" ? row.d1 : row.d2) ?? "";
  }
  const v = row[sortKey as ReportMetric];
  return typeof v === "number" ? v : Number.NEGATIVE_INFINITY;
}

export function sortReportRows(
  rows: ReportRpcRow[],
  config: ReportConfig,
): ReportRpcRow[] {
  const sortKey =
    config.sortKey === config.dimensions[0] ? "d1" : (config.sortKey ?? "d1");
  const dir = config.sortDir === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    const av = rowSortValue(a, sortKey);
    const bv = rowSortValue(b, sortKey);
    if (av < bv) return -1 * dir;
    if (av > bv) return 1 * dir;
    const a1 = a.d1 ?? "";
    const b1 = b.d1 ?? "";
    if (a1 < b1) return -1;
    if (a1 > b1) return 1;
    return 0;
  });
}

/**
 * Collapse high-cardinality dim1 values to top N by first metric + Övriga.
 * Only when a single dimension is used.
 */
export function collapseHighCardinality(
  rows: ReportRpcRow[],
  config: ReportConfig,
  topN = 20,
): ReportRpcRow[] {
  const dim1 = config.dimensions[0]!;
  if (config.dimensions.length !== 1 || !isHighCardinalityDimension(dim1)) {
    return rows;
  }
  const metric = config.metrics[0]!;
  const ranked = [...rows].sort((a, b) => {
    const av = typeof a[metric] === "number" ? (a[metric] as number) : 0;
    const bv = typeof b[metric] === "number" ? (b[metric] as number) : 0;
    return bv - av;
  });
  if (ranked.length <= topN) return ranked;
  const top = ranked.slice(0, topN);
  const rest = ranked.slice(topN);
  const other = mergeRows(rest, "Övriga");
  return [...top, other];
}

function mergeRows(rows: ReportRpcRow[], label: string): ReportRpcRow {
  const out: ReportRpcRow = { d1: label, d2: null };
  let sessions = 0;
  let engaged = 0;
  let purchaseSessions = 0;
  for (const r of rows) {
    for (const [k, v] of Object.entries(r)) {
      if (k === "d1" || k === "d2") continue;
      if (typeof v !== "number") continue;
      const key = k as ReportMetric;
      if (isRateMetric(key) || key === "median_duration_s" || key === "visitors") {
        continue;
      }
      out[key] = ((out[key] as number | undefined) ?? 0) + v;
    }
    sessions += typeof r.sessions === "number" ? r.sessions : 0;
    engaged += typeof r.engaged === "number" ? r.engaged : 0;
    purchaseSessions +=
      typeof r.purchase_sessions === "number" ? r.purchase_sessions : 0;
  }
  if ("engagement_rate" in (rows[0] ?? {}) || rows.some((r) => r.engagement_rate != null)) {
    out.engagement_rate = sessions > 0 ? engaged / sessions : null;
  }
  if (rows.some((r) => r.bounce_rate != null)) {
    out.bounce_rate = sessions > 0 ? (sessions - engaged) / sessions : null;
  }
  if (rows.some((r) => r.conversion_rate != null)) {
    out.conversion_rate = sessions > 0 ? purchaseSessions / sessions : null;
  }
  // visitors / median are non-additive — leave null on Övriga
  if (rows.some((r) => r.visitors != null)) out.visitors = null;
  if (rows.some((r) => r.median_duration_s != null)) out.median_duration_s = null;
  return out;
}

/**
 * For 2 dimensions: keep top 8 values of dim2 (by first metric sum) + Övriga.
 * Rows still listed fully for the table; this helper is used for chart series.
 */
export function topDim2Keys(
  rows: ReportRpcRow[],
  metric: ReportMetric,
  limit = 8,
): { keys: string[]; hasOther: boolean } {
  const sums = new Map<string, number>();
  for (const r of rows) {
    const k = r.d2 ?? "";
    const v = typeof r[metric] === "number" ? (r[metric] as number) : 0;
    sums.set(k, (sums.get(k) ?? 0) + v);
  }
  const ranked = [...sums.entries()].sort((a, b) => b[1] - a[1]);
  if (ranked.length <= limit) {
    return { keys: ranked.map(([k]) => k), hasOther: false };
  }
  return {
    keys: ranked.slice(0, limit).map(([k]) => k),
    hasOther: true,
  };
}

export function buildColumns(config: ReportConfig): ReportColumn[] {
  const cols: ReportColumn[] = [];
  config.dimensions.forEach((d, i) => {
    cols.push({
      key: i === 0 ? "d1" : "d2",
      label: DIMENSION_LABELS_SV[d],
      kind: "dimension",
      format: "text",
    });
  });
  for (const m of config.metrics) {
    let format: ReportColumn["format"] = "number";
    if (isRateMetric(m)) format = "percent";
    else if (m === "purchase_value_sek") format = "sek";
    else if (m === "median_duration_s") format = "duration";
    cols.push({
      key: m,
      label: METRIC_LABELS_SV[m],
      kind: "metric",
      metric: m,
      format,
    });
  }
  return cols;
}

export function buildChart(
  rows: ReportRpcRow[],
  config: ReportConfig,
): ReportChart {
  const dim1 = config.dimensions[0]!;
  const dim2 = config.dimensions[1];
  const metric = config.metrics[0]!;
  const type = config.chartType ?? "bar";
  let yFormat: ReportChart["yFormat"] = "number";
  if (isRateMetric(metric)) yFormat = "percent";
  else if (metric === "purchase_value_sek") yFormat = "sek";
  else if (metric === "median_duration_s") yFormat = "duration";

  if (!dim2) {
    // Single dimension: top 20 for high-card; else all. Series = first metric.
    let chartRows = rows;
    if (isHighCardinalityDimension(dim1)) {
      chartRows = collapseHighCardinality(rows, config, 20);
    }
    const seriesKey = metric;
    const points: ReportChartPoint[] = chartRows.map((r) => ({
      x: r.d1 ?? "",
      label: dimensionValueLabel(dim1, r.d1),
      [seriesKey]:
        typeof r[metric] === "number" ? (r[metric] as number) : null,
    }));
    return {
      type,
      xKey: "x",
      series: [{ key: seriesKey, label: METRIC_LABELS_SV[metric] }],
      points,
      yFormat,
    };
  }

  // Two dimensions: dim1 on X, dim2 as up to 8 series + Övriga
  const { keys, hasOther } = topDim2Keys(rows, metric, 8);
  const keySet = new Set(keys);
  const series: ReportChartSeries[] = keys.map((k) => ({
    key: `s_${k || "_null"}`,
    label: dimensionValueLabel(dim2, k || null),
  }));
  if (hasOther) {
    series.push({ key: "s_other", label: "Övriga" });
  }

  const byX = new Map<string, ReportChartPoint>();
  for (const r of rows) {
    const x = r.d1 ?? "";
    let point = byX.get(x);
    if (!point) {
      point = { x, label: dimensionValueLabel(dim1, r.d1) };
      for (const s of series) point[s.key] = 0;
      byX.set(x, point);
    }
    const d2 = r.d2 ?? "";
    const val = typeof r[metric] === "number" ? (r[metric] as number) : 0;
    if (keySet.has(d2)) {
      const sk = `s_${d2 || "_null"}`;
      point[sk] = (typeof point[sk] === "number" ? (point[sk] as number) : 0) + val;
    } else if (hasOther) {
      point.s_other =
        (typeof point.s_other === "number" ? (point.s_other as number) : 0) +
        val;
    }
  }

  const points = [...byX.values()].sort((a, b) =>
    a.x < b.x ? -1 : a.x > b.x ? 1 : 0,
  );

  return { type, xKey: "x", series, points, yFormat };
}

export function processReportQuery(
  rpc: ReportRpcResult,
  config: ReportConfig,
): {
  columns: ReportColumn[];
  rows: ReportRpcRow[];
  totals: Partial<Record<ReportMetric, number | null>>;
  chart: ReportChart;
  status: ReportRpcStatus;
} {
  let rows = zeroFillTimeRows(rpc.rows ?? [], config);
  // Table keeps full (zero-filled) rows; high-card collapse is chart-oriented
  // but for single high-card dim we also collapse table to top 20 + Övriga
  // for readability (matches chart). Keep RPC total_rows for truncation notice.
  if (
    config.dimensions.length === 1 &&
    isHighCardinalityDimension(config.dimensions[0]!)
  ) {
    rows = collapseHighCardinality(rows, config, 20);
  }
  rows = sortReportRows(rows, config);
  const columns = buildColumns(config);
  const chart = buildChart(
    // Chart uses zero-filled + same collapse rules
    rows,
    config,
  );
  return {
    columns,
    rows,
    totals: rpc.totals ?? {},
    chart,
    status: rpc.status,
  };
}
