/**
 * Client-safe CSV export for Rapporter (UTF-8 BOM + semicolon delimiter).
 */

import {
  DIMENSION_LABELS_SV,
  METRIC_LABELS_SV,
  isRateMetric,
  type ReportDimension,
  type ReportMetric,
} from "@/lib/analytics/v2/reports/config";
import {
  dimensionValueLabel,
  type ReportColumn,
  type ReportRpcRow,
} from "@/lib/analytics/v2/reports/query";

function escapeCsvCell(value: string): string {
  if (/[;"\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function formatMetricForCsv(
  metric: ReportMetric | undefined,
  value: number | null | undefined,
): string {
  if (value == null || Number.isNaN(value)) return "";
  if (metric && isRateMetric(metric)) {
    // Swedish decimal comma, percent as 0–100 with 1 decimal
    return `${(value * 100).toFixed(1).replace(".", ",")}`;
  }
  if (
    metric === "purchase_value_sek" ||
    metric === "purchase_value_net_sek"
  ) {
    return value.toFixed(2).replace(".", ",");
  }
  if (metric === "median_duration_s") {
    return Math.round(value).toString();
  }
  return String(value);
}

export function buildReportCsv(opts: {
  columns: ReportColumn[];
  rows: ReportRpcRow[];
  totals: Partial<Record<ReportMetric, number | null>>;
  dimensions: ReportDimension[];
}): string {
  const { columns, rows, totals, dimensions } = opts;
  const header = columns.map((c) => escapeCsvCell(c.label)).join(";");
  const lines: string[] = [header];

  for (const row of rows) {
    const cells = columns.map((col) => {
      if (col.kind === "dimension") {
        const dimIdx = col.key === "d1" ? 0 : 1;
        const dim = dimensions[dimIdx]!;
        const raw = col.key === "d1" ? row.d1 : row.d2;
        return escapeCsvCell(dimensionValueLabel(dim, raw));
      }
      const v = row[col.key as ReportMetric];
      return escapeCsvCell(
        formatMetricForCsv(col.metric, typeof v === "number" ? v : null),
      );
    });
    lines.push(cells.join(";"));
  }

  // Totalt summary row
  const totalCells = columns.map((col, i) => {
    if (col.kind === "dimension") {
      return i === 0 ? escapeCsvCell("Totalt") : "";
    }
    const v = totals[col.key as ReportMetric];
    return escapeCsvCell(
      formatMetricForCsv(col.metric, typeof v === "number" ? v : null),
    );
  });
  lines.push(totalCells.join(";"));

  return `\uFEFF${lines.join("\n")}`;
}

export function downloadReportCsv(filename: string, csv: string): void {
  if (typeof window === "undefined") return;
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".csv") ? filename : `${filename}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

/** Stable filename slug from report name. */
export function reportCsvFilename(name: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9åäö]+/gi, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);
  return `${slug || "rapport"}.csv`;
}

export { DIMENSION_LABELS_SV, METRIC_LABELS_SV };
