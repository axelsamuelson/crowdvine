/**
 * Dual Y-axis decision for report charts (incl. horizontal bars).
 * Dual when counts mix with shares, OR when kronor mix with counts.
 */

import { isRateMetric, type ReportMetric } from "@/lib/analytics/v2/reports/config";

const SEK_METRICS = new Set<ReportMetric>([
  "purchase_value_sek",
  "purchase_value_net_sek",
]);

export function isSekMetric(m: string): boolean {
  return SEK_METRICS.has(m as ReportMetric);
}

/** Count-like metrics (not rate, not sek, not duration). */
export function isCountMetric(m: string): boolean {
  if (isRateMetric(m) || isSekMetric(m)) return false;
  if (m === "median_duration_s") return false;
  return true;
}

export type DualAxisDecision = {
  dualAxis: boolean;
  /** Metrics that belong on the secondary (right / upper) axis. */
  rightAxis: Set<ReportMetric>;
  leftFormat: "number" | "percent" | "sek" | "duration";
  rightFormat?: "number" | "percent" | "sek" | "duration";
};

function metricFormat(m: ReportMetric): DualAxisDecision["leftFormat"] {
  if (isRateMetric(m)) return "percent";
  if (isSekMetric(m)) return "sek";
  if (m === "median_duration_s") return "duration";
  return "number";
}

/**
 * Decide dual axis for the charted metrics (1-dimension multi-metric charts).
 * Priority: rate vs non-rate, else sek vs count.
 */
export function decideDualAxis(metrics: ReportMetric[]): DualAxisDecision {
  const hasRate = metrics.some(isRateMetric);
  const hasNonRate = metrics.some((m) => !isRateMetric(m));
  const hasSek = metrics.some(isSekMetric);
  const hasCount = metrics.some(isCountMetric);

  if (hasRate && hasNonRate) {
    const right = new Set(metrics.filter(isRateMetric));
    const primary = metrics.find((m) => !isRateMetric(m)) ?? metrics[0]!;
    const secondary = metrics.find(isRateMetric)!;
    return {
      dualAxis: true,
      rightAxis: right,
      leftFormat: metricFormat(primary),
      rightFormat: metricFormat(secondary),
    };
  }

  if (hasSek && hasCount) {
    const right = new Set(metrics.filter(isSekMetric));
    const primary = metrics.find(isCountMetric) ?? metrics[0]!;
    const secondary = metrics.find(isSekMetric)!;
    return {
      dualAxis: true,
      rightAxis: right,
      leftFormat: metricFormat(primary),
      rightFormat: metricFormat(secondary),
    };
  }

  const primary = metrics[0]!;
  return {
    dualAxis: false,
    rightAxis: new Set(),
    leftFormat: metricFormat(primary),
  };
}
