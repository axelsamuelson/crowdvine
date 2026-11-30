/**
 * Pure helpers for the admin overview time-series chart.
 * Buckets follow analytics_daily_rollup grain (day / Stockholm week / month).
 */

import { formatStockholmDisplayDate, stockholmWeekStartKey } from "@/lib/analytics/stockholm-time";
import type { AnalyticsV2Grain } from "@/lib/analytics/v2/filters";
import { formatSvNumber, formatSvPercent } from "@/lib/analytics/v2/labels";

export type MetricKey =
  | "sessions"
  | "engaged"
  | "plp"
  | "pdp"
  | "cart"
  | "checkout"
  | "purchases";

export type ChartMode = "count" | "share";

export type SeriesLike = {
  day: string;
  bucket?: string;
  sessions: number;
  engaged?: number;
  plp?: number;
  pdp?: number;
  cart?: number;
  checkout?: number;
  purchases?: number;
};

export type ChartAnnotation = {
  id: string;
  date: string;
  label: string;
  category: string;
  url?: string | null;
};

export type ChartRow = {
  bucket: string;
  label: string;
  title: string;
  incomplete: boolean;
  sessions: number;
  primaryRaw: number;
  secondaryRaw: number | null;
  /** Plotted value before the incomplete-segment split (count, share, or 7-day mean). */
  primaryPlot: number | null;
  secondaryPlot: number | null;
  primarySolid: number | null;
  primaryDash: number | null;
  secondarySolid: number | null;
  secondaryDash: number | null;
  /** Raw daily value, drawn as a dot when grain is day and mode is count. */
  primaryDaily: number | null;
  secondaryDaily: number | null;
  previousPlot: number | null;
  previousRaw: number | null;
};

export function bucketOf(point: SeriesLike): string {
  return point.bucket || point.day;
}

export function addDays(key: string, days: number): string {
  const [y, m, d] = key.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

export function bucketBounds(
  bucket: string,
  grain: AnalyticsV2Grain,
): { from: string; to: string } {
  if (grain === "day") return { from: bucket, to: bucket };
  if (grain === "week") return { from: bucket, to: addDays(bucket, 6) };
  const [y, m] = bucket.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const mm = String(m).padStart(2, "0");
  return {
    from: `${y}-${mm}-01`,
    to: `${y}-${mm}-${String(last).padStart(2, "0")}`,
  };
}

/** True when the bucket still contains today, so the period has not closed. */
export function isBucketInProgress(
  bucket: string,
  grain: AnalyticsV2Grain,
  today: string,
): boolean {
  if (!bucket || !today) return false;
  if (grain === "day") return bucket === today;
  if (grain === "week") {
    const end = addDays(bucket, 6);
    return today >= bucket && today <= end;
  }
  return bucket === today.slice(0, 7);
}

export function annotationBucket(
  date: string,
  grain: AnalyticsV2Grain,
): string {
  const day = String(date).slice(0, 10);
  if (grain === "day") return day;
  if (grain === "week") return stockholmWeekStartKey(day);
  return day.slice(0, 7);
}

/** Trailing mean. Null until a full window exists. */
export function trailingAverage(
  values: Array<number | null>,
  window = 7,
): Array<number | null> {
  return values.map((_, i) => {
    if (i < window - 1) return null;
    let sum = 0;
    for (let j = i - window + 1; j <= i; j++) sum += values[j] ?? 0;
    return sum / window;
  });
}

/** Place previous points on the current index, lining up the ends when lengths differ. */
export function alignEnd<T>(
  currentLength: number,
  previous: T[],
): Array<T | null> {
  const offset = currentLength - previous.length;
  return Array.from({ length: currentLength }, (_, i) => {
    const j = i - offset;
    if (j < 0 || j >= previous.length) return null;
    return previous[j] ?? null;
  });
}

/**
 * Solid line stops before the last point. A second series draws only the
 * last segment so it can be dashed when that bucket is still open.
 */
export function splitLastSegment(
  values: Array<number | null>,
  dashLast: boolean,
): { solid: Array<number | null>; dash: Array<number | null> } {
  if (!dashLast || values.length < 2) {
    return { solid: values, dash: values.map(() => null) };
  }
  const last = values.length - 1;
  if (values[last] == null || values[last - 1] == null) {
    return { solid: values, dash: values.map(() => null) };
  }
  return {
    solid: values.map((v, i) => (i === last ? null : v)),
    dash: values.map((v, i) => (i >= last - 1 ? v : null)),
  };
}

export function metricValue(point: SeriesLike, key: MetricKey): number {
  const n = point[key];
  return typeof n === "number" && Number.isFinite(n) ? n : 0;
}

export function share(metric: number, sessions: number): number | null {
  if (!Number.isFinite(sessions) || sessions <= 0) return null;
  return metric / sessions;
}

export function sumMetric(points: SeriesLike[], key: MetricKey): number {
  return points.reduce((sum, point) => sum + metricValue(point, key), 0);
}

export function periodShare(
  points: SeriesLike[],
  key: MetricKey,
): number | null {
  return share(sumMetric(points, key), sumMetric(points, "sessions"));
}

/** Same absolute + percent shape as KpiCard's "mot föregående" line. */
export function formatPeriodDelta(
  current: number,
  previous: number | null,
  mode: ChartMode,
): string | null {
  if (previous == null || !Number.isFinite(previous)) return null;
  const abs = current - previous;
  const comparePct = previous !== 0 ? (abs / previous) * 100 : null;
  const pctText =
    comparePct != null && Math.abs(comparePct) < 10_000
      ? ` (${comparePct >= 0 ? "+" : ""}${formatSvPercent(comparePct / 100)})`
      : "";
  const absText =
    mode === "share"
      ? `${abs >= 0 ? "+" : ""}${formatSvPercent(abs)}`
      : `${abs >= 0 ? "+" : ""}${formatSvNumber(abs)}`;
  return `${absText}${pctText} mot föregående`;
}

export function formatPeriodValue(
  value: number | null,
  mode: ChartMode,
): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return mode === "share" ? formatSvPercent(value) : formatSvNumber(value);
}

export function formatBucketTick(
  bucket: string,
  grain: AnalyticsV2Grain,
): string {
  if (grain === "month") {
    const full = formatStockholmDisplayDate(`${bucket}-01`);
    return full.split(" ").slice(1).join(" ") || bucket;
  }
  const parts = formatStockholmDisplayDate(bucket).split(" ");
  return `${parts[0] ?? bucket} ${parts[1] ?? ""}`.trim();
}

export function formatBucketTitle(
  bucket: string,
  grain: AnalyticsV2Grain,
): string {
  if (grain === "month") return formatBucketTick(bucket, grain);
  if (grain === "week") return `Vecka ${formatStockholmDisplayDate(bucket)}`;
  return formatStockholmDisplayDate(bucket);
}

function plotValues(
  points: SeriesLike[],
  key: MetricKey,
  grain: AnalyticsV2Grain,
  mode: ChartMode,
): Array<number | null> {
  const raw = points.map((point) => metricValue(point, key));
  if (mode === "share") {
    return points.map((point, i) => share(raw[i] ?? 0, metricValue(point, "sessions")));
  }
  if (grain === "day") return trailingAverage(raw);
  return raw;
}

export function buildChartRows(input: {
  series: SeriesLike[];
  previous: SeriesLike[] | null;
  grain: AnalyticsV2Grain;
  mode: ChartMode;
  primary: MetricKey;
  secondary: MetricKey | null;
  today: string;
}): ChartRow[] {
  const { series, previous, grain, mode, primary, secondary, today } = input;
  const useDailyDots = grain === "day" && mode === "count";
  const primaryPlot = plotValues(series, primary, grain, mode);
  const secondaryPlot = secondary
    ? plotValues(series, secondary, grain, mode)
    : series.map(() => null);
  const prevPlot = previous
    ? plotValues(previous, primary, grain, mode)
    : [];
  const prevRaw = previous
    ? previous.map((point) => metricValue(point, primary))
    : [];
  const alignedPrev = alignEnd(series.length, prevPlot);
  const alignedPrevRaw = alignEnd(series.length, prevRaw);
  const lastBucket = series.length ? bucketOf(series[series.length - 1]!) : "";
  const dashLast =
    series.length > 0 && isBucketInProgress(lastBucket, grain, today);
  const primarySplit = splitLastSegment(primaryPlot, dashLast);
  const secondarySplit = splitLastSegment(secondaryPlot, dashLast);

  return series.map((point, i) => {
    const bucket = bucketOf(point);
    const incomplete = i === series.length - 1 && dashLast;
    return {
      bucket,
      label: formatBucketTick(bucket, grain),
      title: formatBucketTitle(bucket, grain),
      incomplete,
      sessions: metricValue(point, "sessions"),
      primaryRaw: metricValue(point, primary),
      secondaryRaw: secondary ? metricValue(point, secondary) : null,
      primaryPlot: primaryPlot[i] ?? null,
      secondaryPlot: secondary ? (secondaryPlot[i] ?? null) : null,
      primarySolid: primarySplit.solid[i] ?? null,
      primaryDash: primarySplit.dash[i] ?? null,
      secondarySolid: secondary ? (secondarySplit.solid[i] ?? null) : null,
      secondaryDash: secondary ? (secondarySplit.dash[i] ?? null) : null,
      primaryDaily: useDailyDots ? metricValue(point, primary) : null,
      secondaryDaily: useDailyDots && secondary ? metricValue(point, secondary) : null,
      previousPlot: alignedPrev[i] ?? null,
      previousRaw: alignedPrevRaw[i] ?? null,
    };
  });
}

export function groupAnnotationsByBucket(
  annotations: ChartAnnotation[],
  grain: AnalyticsV2Grain,
  hidden: ReadonlySet<string>,
  buckets: ReadonlySet<string>,
): Array<{ bucket: string; items: ChartAnnotation[] }> {
  const map = new Map<string, ChartAnnotation[]>();
  for (const annotation of annotations) {
    if (hidden.has(annotation.category)) continue;
    const bucket = annotationBucket(annotation.date, grain);
    if (!buckets.has(bucket)) continue;
    const list = map.get(bucket) ?? [];
    list.push(annotation);
    map.set(bucket, list);
  }
  return [...map.entries()]
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
    .map(([bucket, items]) => ({ bucket, items }));
}
