/**
 * Report date field validation — commit on blur/Enter only.
 * Well-formed dates before the earliest bound are clamped (not errored).
 */

import { ANALYTICS_V2_EARLIEST } from "@/lib/analytics/v2/filters";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export const REPORT_DATE_ERROR =
  "Ange datum som ÅÅÅÅ-MM-DD, tidigast 2026-08-07.";

/** Complete ÅÅÅÅ-MM-DD that exists on the calendar (no earliest bound). */
export function isCompleteReportCalendarDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false;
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

/**
 * Clamp a complete calendar date to the analytics earliest bound.
 * Does not validate format — call only after `isCompleteReportCalendarDate`.
 */
export function clampReportDateToEarliest(value: string): string {
  return value < ANALYTICS_V2_EARLIEST ? ANALYTICS_V2_EARLIEST : value;
}

/**
 * Commit a date field on blur/Enter: invalid/incomplete → format error;
 * well-formed before min → clamped to earliest; otherwise unchanged.
 */
export function commitReportDateInput(
  value: string,
): { ok: true; value: string } | { ok: false; error: string } {
  if (!isCompleteReportCalendarDate(value)) {
    return { ok: false, error: REPORT_DATE_ERROR };
  }
  return { ok: true, value: clampReportDateToEarliest(value) };
}

/** Valid committed date: complete calendar date on/after earliest. */
export function isValidReportDateInput(value: string): boolean {
  if (!isCompleteReportCalendarDate(value)) return false;
  return value >= ANALYTICS_V2_EARLIEST;
}

export function reportDateFieldError(value: string): string | null {
  const result = commitReportDateInput(value);
  return result.ok ? null : result.error;
}

/** Both dates valid and from ≤ to — safe to run a query. */
export function areReportDatesReady(from: string, to: string): boolean {
  if (!isValidReportDateInput(from) || !isValidReportDateInput(to)) return false;
  return from <= to;
}
