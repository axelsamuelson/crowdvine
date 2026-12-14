/**
 * Report date field validation — commit on blur/Enter only.
 */

import { ANALYTICS_V2_EARLIEST } from "@/lib/analytics/v2/filters";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export const REPORT_DATE_ERROR =
  "Ange datum som ÅÅÅÅ-MM-DD, tidigast 2026-08-07.";

export function isValidReportDateInput(value: string): boolean {
  if (!ISO_DATE.test(value)) return false;
  if (value < ANALYTICS_V2_EARLIEST) return false;
  // Reject impossible calendar dates (e.g. 2026-13-01).
  const [y, m, d] = value.split("-").map(Number);
  const dt = new Date(Date.UTC(y!, m! - 1, d!));
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== m! - 1 ||
    dt.getUTCDate() !== d
  ) {
    return false;
  }
  return true;
}

export function reportDateFieldError(value: string): string | null {
  if (isValidReportDateInput(value)) return null;
  return REPORT_DATE_ERROR;
}

/** Both dates valid and from ≤ to — safe to run a query. */
export function areReportDatesReady(from: string, to: string): boolean {
  if (!isValidReportDateInput(from) || !isValidReportDateInput(to)) return false;
  return from <= to;
}
