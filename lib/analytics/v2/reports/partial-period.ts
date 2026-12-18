/**
 * Mark incomplete week/month buckets as delvecka / delmånad.
 * Independent of low-n greying (< 30 visits).
 */

import {
  nextDateKey,
  stockholmWeekStartKey,
} from "@/lib/analytics/stockholm-time";
import type { ReportDimension } from "@/lib/analytics/v2/reports/config";

function addDays(key: string, days: number): string {
  const [y, m, d] = key.split("-").map(Number);
  const noon = new Date(Date.UTC(y!, m! - 1, d!, 12, 0, 0));
  noon.setUTCDate(noon.getUTCDate() + days);
  return noon.toISOString().slice(0, 10);
}

function monthEndKey(monthKey: string): string {
  const [y, m] = monthKey.split("-").map(Number);
  // Day 0 of next month = last day of this month (UTC).
  const last = new Date(Date.UTC(y!, m!, 0, 12, 0, 0));
  return last.toISOString().slice(0, 10);
}

/**
 * True when a week/month bucket is only partially covered by [rangeFrom, rangeTo].
 * Day grain never returns a label.
 */
export function partialPeriodLabel(
  dim: ReportDimension,
  bucketKey: string | null | undefined,
  rangeFrom: string,
  rangeTo: string,
): "delvecka" | "delmånad" | null {
  if (!bucketKey || bucketKey === "Övriga") return null;

  if (dim === "week") {
    const weekStart = stockholmWeekStartKey(bucketKey) || bucketKey;
    const weekEnd = addDays(weekStart, 6);
    if (rangeFrom > weekStart || rangeTo < weekEnd) return "delvecka";
    return null;
  }

  if (dim === "month") {
    const monthKey = bucketKey.slice(0, 7);
    const monthStart = `${monthKey}-01`;
    const monthEnd = monthEndKey(monthKey);
    if (rangeFrom > monthStart || rangeTo < monthEnd) return "delmånad";
    return null;
  }

  return null;
}

/** Whether a data row should show the · <30 besök hint (sessions > 0 and < 30). */
export function isLowVolumeRow(sessions: number): boolean {
  return sessions > 0 && sessions < 30;
}

/** Exported for tests — next civil day after key. */
export function partialPeriodNextDateKey(key: string): string {
  return nextDateKey(key);
}
