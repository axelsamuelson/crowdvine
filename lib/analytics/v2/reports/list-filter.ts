/**
 * List page filter: Alla / Standard / Mina + search over name, description,
 * dimension labels and metric labels.
 */

import {
  DIMENSION_LABELS_SV,
  METRIC_LABELS_SV,
  type ReportConfig,
  type ReportDimension,
  type ReportMetric,
} from "@/lib/analytics/v2/reports/config";

export type ReportListTab = "all" | "standard" | "mine";

export type ReportListEntry = {
  kind: "standard" | "saved";
  id: string;
  name: string;
  description?: string;
  amberNote?: string;
  config: ReportConfig;
  updatedAt?: string;
};

export function searchableReportText(entry: ReportListEntry): string {
  const dimLabels = (entry.config.dimensions ?? []).map(
    (d) => DIMENSION_LABELS_SV[d as ReportDimension] ?? d,
  );
  const metricLabels = (entry.config.metrics ?? []).map(
    (m) => METRIC_LABELS_SV[m as ReportMetric] ?? m,
  );
  return [
    entry.name,
    entry.description ?? "",
    ...dimLabels,
    ...metricLabels,
  ]
    .join(" ")
    .toLowerCase();
}

export function reportMatchesQuery(
  entry: ReportListEntry,
  query: string,
): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return searchableReportText(entry).includes(q);
}

export function filterReportList(
  entries: ReportListEntry[],
  tab: ReportListTab,
  query: string,
): ReportListEntry[] {
  return entries.filter((entry) => {
    if (tab === "standard" && entry.kind !== "standard") return false;
    if (tab === "mine" && entry.kind !== "saved") return false;
    return reportMatchesQuery(entry, query);
  });
}

export function partitionReportList(entries: ReportListEntry[]): {
  standard: ReportListEntry[];
  mine: ReportListEntry[];
} {
  return {
    standard: entries.filter((e) => e.kind === "standard"),
    mine: entries.filter((e) => e.kind === "saved"),
  };
}

export function metricChipLabels(
  metrics: string[],
  max = 3,
): { shown: string[]; extra: number } {
  const labels = metrics.map((m) => METRIC_LABELS_SV[m as ReportMetric] ?? m);
  if (labels.length <= max) return { shown: labels, extra: 0 };
  return { shown: labels.slice(0, max), extra: labels.length - max };
}
