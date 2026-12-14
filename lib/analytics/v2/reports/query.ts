/**
 * Post-process analytics_reports_rpc results: zero-fill time buckets,
 * high-cardinality top-N + Övriga (chart only), chart series, column defs.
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
import { decideDualAxis } from "@/lib/analytics/v2/reports/dual-axis";

export type ReportRpcRow = {
  d1: string | null;
  d2?: string | null;
  /** Always present from RPC for low-n greying / Övriga rate math. */
  row_sessions?: number | null;
  row_engaged?: number | null;
  row_purchase_sessions?: number | null;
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
  yAxisId?: "left" | "right";
  format?: "number" | "percent" | "sek" | "duration";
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
  yFormatRight?: "number" | "percent" | "sek" | "duration";
  dualAxis?: boolean;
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
  "purchases_net",
  "purchase_value_sek",
  "purchase_value_net_sek",
]);

const NON_ADDITIVE_METRICS = new Set<ReportMetric>([
  "visitors",
  "engagement_rate",
  "bounce_rate",
  "conversion_rate",
  "median_duration_s",
]);

export function isNonAdditiveMetric(m: string): boolean {
  return NON_ADDITIVE_METRICS.has(m as ReportMetric);
}

function metricFormat(m: ReportMetric): ReportChart["yFormat"] {
  if (isRateMetric(m)) return "percent";
  if (m === "purchase_value_sek" || m === "purchase_value_net_sek") return "sek";
  if (m === "median_duration_s") return "duration";
  return "number";
}

function emptyMetricValues(
  metrics: ReportMetric[],
): Partial<ReportRpcRow> {
  const out: Partial<ReportRpcRow> = {
    row_sessions: 0,
    row_engaged: 0,
    row_purchase_sessions: 0,
  };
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

/** Month bucket keys ("2026-10" or "2026-10-01") → "okt 2026" (sv, lower-case). */
export function formatReportMonthLabel(value: string): string {
  const key = value.slice(0, 7);
  const match = /^(\d{4})-(\d{2})$/.exec(key);
  if (!match) return value;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (!year || month < 1 || month > 12) return value;
  const formatted = new Intl.DateTimeFormat("sv-SE", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, 1)));
  return formatted.replace(/\./g, "").toLowerCase();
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
  if (dim === "month") return formatReportMonthLabel(value);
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

export function rowSessionsOf(row: ReportRpcRow): number {
  if (typeof row.row_sessions === "number") return row.row_sessions;
  if (typeof row.sessions === "number") return row.sessions;
  return 0;
}

/**
 * Fill missing day/week/month buckets with zero metric rows.
 * Works when the time dimension is dim1 or dim2.
 */
export function zeroFillTimeRows(
  rows: ReportRpcRow[],
  config: ReportConfig,
): ReportRpcRow[] {
  const dim1 = config.dimensions[0]!;
  const dim2 = config.dimensions[1];
  const zeros = emptyMetricValues(config.metrics);

  if (isTimeDimension(dim1) && !dim2) {
    const buckets = timeBuckets(dim1, config.from, config.to);
    const byKey = new Map<string, ReportRpcRow>();
    for (const r of rows) byKey.set(r.d1 ?? "", r);
    return buckets.map((b) => byKey.get(b) ?? { d1: b, d2: null, ...zeros });
  }

  if (isTimeDimension(dim1) && dim2) {
    const buckets = timeBuckets(dim1, config.from, config.to);
    const d2Keys = [...new Set(rows.map((r) => r.d2 ?? ""))];
    if (d2Keys.length === 0) {
      return buckets.map((b) => ({ d1: b, d2: null, ...zeros }));
    }
    const byKey = new Map<string, ReportRpcRow>();
    for (const r of rows) byKey.set(`${r.d1 ?? ""}\0${r.d2 ?? ""}`, r);
    const out: ReportRpcRow[] = [];
    for (const b of buckets) {
      for (const d2 of d2Keys) {
        out.push(
          byKey.get(`${b}\0${d2}`) ?? {
            d1: b,
            d2: d2 || null,
            ...zeros,
          },
        );
      }
    }
    return out;
  }

  if (dim2 && isTimeDimension(dim2)) {
    const buckets = timeBuckets(dim2, config.from, config.to);
    const d1Keys = [...new Set(rows.map((r) => r.d1 ?? ""))];
    if (d1Keys.length === 0) {
      return buckets.map((b) => ({ d1: null, d2: b, ...zeros }));
    }
    const byKey = new Map<string, ReportRpcRow>();
    for (const r of rows) byKey.set(`${r.d1 ?? ""}\0${r.d2 ?? ""}`, r);
    const out: ReportRpcRow[] = [];
    for (const d1 of d1Keys) {
      for (const b of buckets) {
        out.push(
          byKey.get(`${d1}\0${b}`) ?? {
            d1: d1 || null,
            d2: b,
            ...zeros,
          },
        );
      }
    }
    return out;
  }

  return rows;
}

function rowSortValue(row: ReportRpcRow, sortKey: string): string | number {
  if (sortKey === "d1" || sortKey === "d2") {
    return (sortKey === "d1" ? row.d1 : row.d2) ?? "";
  }
  if (sortKey === "sessions" || sortKey === "row_sessions") {
    return rowSessionsOf(row);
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
 * Chart-only helper — table/CSV must keep the full row set.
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
    const av =
      typeof a[metric] === "number"
        ? (a[metric] as number)
        : rowSessionsOf(a);
    const bv =
      typeof b[metric] === "number"
        ? (b[metric] as number)
        : rowSessionsOf(b);
    return bv - av;
  });
  if (ranked.length <= topN) return ranked;
  const top = ranked.slice(0, topN);
  const rest = ranked.slice(topN);
  const other = mergeRows(rest, "Övriga", config.metrics);
  return [...top, other];
}

function mergeRows(
  rows: ReportRpcRow[],
  label: string,
  metrics: ReportMetric[],
): ReportRpcRow {
  const out: ReportRpcRow = {
    d1: label,
    d2: null,
    row_sessions: 0,
    row_engaged: 0,
    row_purchase_sessions: 0,
  };
  let sessions = 0;
  let engaged = 0;
  let purchaseSessions = 0;

  for (const r of rows) {
    const rs = rowSessionsOf(r);
    const re =
      typeof r.row_engaged === "number"
        ? r.row_engaged
        : typeof r.engaged === "number"
          ? r.engaged
          : 0;
    const rp =
      typeof r.row_purchase_sessions === "number"
        ? r.row_purchase_sessions
        : typeof r.purchase_sessions === "number"
          ? r.purchase_sessions
          : 0;
    sessions += rs;
    engaged += re;
    purchaseSessions += rp;

    for (const m of metrics) {
      if (isNonAdditiveMetric(m)) continue;
      const v = r[m];
      if (typeof v !== "number") continue;
      out[m] = ((out[m] as number | undefined) ?? 0) + v;
    }
  }

  out.row_sessions = sessions;
  out.row_engaged = engaged;
  out.row_purchase_sessions = purchaseSessions;
  if (metrics.includes("sessions")) out.sessions = sessions;
  if (metrics.includes("engaged")) out.engaged = engaged;
  if (metrics.includes("purchase_sessions")) {
    out.purchase_sessions = purchaseSessions;
  }
  if (metrics.includes("engagement_rate")) {
    out.engagement_rate = sessions > 0 ? engaged / sessions : null;
  }
  if (metrics.includes("bounce_rate")) {
    out.bounce_rate = sessions > 0 ? (sessions - engaged) / sessions : null;
  }
  if (metrics.includes("conversion_rate")) {
    out.conversion_rate =
      sessions > 0 ? purchaseSessions / sessions : null;
  }
  if (metrics.includes("visitors")) out.visitors = null;
  if (metrics.includes("median_duration_s")) out.median_duration_s = null;
  return out;
}

/**
 * For 2 dimensions: keep top 8 values of dim2 (by metric sum) + Övriga.
 * For non-additive metrics, Övriga is omitted (rates/uniques must not be summed).
 */
export function topDim2Keys(
  rows: ReportRpcRow[],
  metric: ReportMetric,
  limit = 8,
): { keys: string[]; hasOther: boolean } {
  const sums = new Map<string, number>();
  for (const r of rows) {
    const k = r.d2 ?? "";
    const v =
      typeof r[metric] === "number"
        ? (r[metric] as number)
        : rowSessionsOf(r);
    sums.set(k, (sums.get(k) ?? 0) + (Number.isFinite(v) ? v : 0));
  }
  const ranked = [...sums.entries()].sort((a, b) => b[1] - a[1]);
  if (ranked.length <= limit) {
    return { keys: ranked.map(([k]) => k), hasOther: false };
  }
  const allowOther = !isNonAdditiveMetric(metric);
  return {
    keys: ranked.slice(0, limit).map(([k]) => k),
    hasOther: allowOther,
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
    cols.push({
      key: m,
      label: METRIC_LABELS_SV[m],
      kind: "metric",
      metric: m,
      format: metricFormat(m),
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
  const type = config.chartType ?? "bar";
  const metrics = config.metrics;

  if (!dim2) {
    let chartRows = rows;
    if (isHighCardinalityDimension(dim1)) {
      chartRows = collapseHighCardinality(rows, config, 20);
    }

    const dual = decideDualAxis(metrics);
    const dualAxis = dual.dualAxis;

    const series: ReportChartSeries[] = metrics.map((m) => {
      const format = metricFormat(m);
      const yAxisId: "left" | "right" | undefined = dualAxis
        ? dual.rightAxis.has(m)
          ? "right"
          : "left"
        : undefined;
      return {
        key: m,
        label: METRIC_LABELS_SV[m],
        yAxisId,
        format,
      };
    });

    const points: ReportChartPoint[] = chartRows.map((r) => {
      const point: ReportChartPoint = {
        x: r.d1 ?? "",
        label: dimensionValueLabel(dim1, r.d1),
      };
      for (const m of metrics) {
        point[m] = typeof r[m] === "number" ? (r[m] as number) : null;
      }
      return point;
    });

    return {
      type,
      xKey: "x",
      series,
      points,
      yFormat: dual.leftFormat,
      yFormatRight: dual.rightFormat,
      dualAxis,
    };
  }

  // Two dimensions: dim1 on X, dim2 as up to 8 series (+ Övriga only if additive)
  const metric = metrics[0]!;
  const { keys, hasOther } = topDim2Keys(rows, metric, 8);
  const keySet = new Set(keys);
  const series: ReportChartSeries[] = keys.map((k) => ({
    key: `s_${k || "_null"}`,
    label: dimensionValueLabel(dim2, k || null),
    format: metricFormat(metric),
  }));
  if (hasOther) {
    series.push({
      key: "s_other",
      label: "Övriga",
      format: metricFormat(metric),
    });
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
    const d2v = r.d2 ?? "";
    const val = typeof r[metric] === "number" ? (r[metric] as number) : 0;
    if (keySet.has(d2v)) {
      const sk = `s_${d2v || "_null"}`;
      point[sk] =
        (typeof point[sk] === "number" ? (point[sk] as number) : 0) + val;
    } else if (hasOther) {
      point.s_other =
        (typeof point.s_other === "number" ? (point.s_other as number) : 0) +
        val;
    }
  }

  const points = [...byX.values()].sort((a, b) =>
    a.x < b.x ? -1 : a.x > b.x ? 1 : 0,
  );

  return {
    type,
    xKey: "x",
    series,
    points,
    yFormat: metricFormat(metric),
    dualAxis: false,
  };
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
  // Skip zero-fill when the RPC hit the 500-row cap — missing later buckets
  // were cut off, not actually empty.
  const sourceRows = rpc.rows ?? [];
  const filled = rpc.status?.truncated
    ? sourceRows
    : zeroFillTimeRows(sourceRows, config);
  const tableRows = sortReportRows(filled, config);
  const columns = buildColumns(config);
  // Chart: may collapse high-cardinality dims independently.
  const chart = buildChart(tableRows, config);
  return {
    columns,
    rows: tableRows,
    totals: rpc.totals ?? {},
    chart,
    status: rpc.status,
  };
}
