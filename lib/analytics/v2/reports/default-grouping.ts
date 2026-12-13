/**
 * Default time-dimension grouping for new reports / templates.
 * Matches Analytics V2: week when the inclusive range is ≥ 28 days, else day.
 * Never auto-selects month. Saved reports keep their stored choice.
 */

import { inclusiveDayCount } from "@/lib/analytics/v2/filters";
import type { ReportDimension } from "@/lib/analytics/v2/reports/config";

/** Inclusive day span → default time grain for new configs. */
export function defaultTimeDimensionForRange(
  from: string,
  to: string,
): Extract<ReportDimension, "day" | "week"> {
  return inclusiveDayCount(from, to) >= 28 ? "week" : "day";
}
