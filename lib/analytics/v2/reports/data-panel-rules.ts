/**
 * Selection rules for the "Lägg till data" panel (pure, testable).
 */

import {
  applyMetricToggle,
  defaultChartType,
  isTimeDimension,
  type ReportConfig,
  type ReportDimension,
  type ReportMetric,
} from "@/lib/analytics/v2/reports/config";
import {
  FIELD_CATALOG,
  HIDDEN_UTM_DIMENSION_KEYS,
  type FieldCatalogEntry,
  type FieldKind,
} from "@/lib/analytics/v2/reports/field-catalog";

export const MAX_DIMENSIONS = 2;
export const MAX_METRICS = 5;

export type DimensionToggleResult =
  | { ok: true; dimensions: ReportDimension[] }
  | { ok: false; reason: "max" | "time" | "coming_soon" | "hidden" | "unknown" };

export type MetricToggleResult =
  | {
      ok: true;
      metrics: ReportMetric[];
      sortKey?: string;
      sortDir?: "asc" | "desc";
    }
  | { ok: false; reason: "max" | "last_locked" | "coming_soon" | "unknown" };

export function isHiddenUtmKey(key: string): boolean {
  return (HIDDEN_UTM_DIMENSION_KEYS as readonly string[]).includes(key);
}

export function catalogField(
  kind: FieldKind,
  key: string,
): FieldCatalogEntry | undefined {
  return FIELD_CATALOG.find(
    (f) => f.kind === kind && f.key === key && !f.hidden,
  );
}

/** Why a dimension checkbox is disabled (other than already at capacity). */
export function dimensionDisableReason(
  selected: readonly string[],
  key: string,
): "coming_soon" | "hidden" | "time" | null {
  if (isHiddenUtmKey(key)) return "hidden";
  const entry = catalogField("dimension", key);
  if (!entry || entry.comingSoon) return "coming_soon";
  if (selected.includes(key)) return null;
  if (isTimeDimension(key) && selected.some(isTimeDimension)) return "time";
  return null;
}

export function canSelectDimension(
  selected: readonly string[],
  key: string,
): boolean {
  if (selected.includes(key)) return true;
  if (dimensionDisableReason(selected, key)) return false;
  if (selected.length >= MAX_DIMENSIONS) return false;
  return true;
}

export function toggleDimensionSelection(
  selected: ReportDimension[],
  key: string,
): DimensionToggleResult {
  if (isHiddenUtmKey(key)) return { ok: false, reason: "hidden" };
  const entry = catalogField("dimension", key);
  if (!entry) return { ok: false, reason: "unknown" };
  if (entry.comingSoon) return { ok: false, reason: "coming_soon" };

  const has = selected.includes(key as ReportDimension);
  if (has) {
    if (selected.length <= 1) {
      // Keep at least one dimension for a valid report config.
      return { ok: false, reason: "max" };
    }
    return {
      ok: true,
      dimensions: selected.filter((d) => d !== key),
    };
  }
  if (selected.length >= MAX_DIMENSIONS) return { ok: false, reason: "max" };
  if (isTimeDimension(key) && selected.some(isTimeDimension)) {
    return { ok: false, reason: "time" };
  }
  return { ok: true, dimensions: [...selected, key as ReportDimension] };
}

export function toggleMetricSelection(
  config: Pick<ReportConfig, "metrics" | "sortKey" | "sortDir">,
  key: string,
): MetricToggleResult {
  const entry = catalogField("metric", key);
  if (!entry) return { ok: false, reason: "unknown" };
  if (entry.comingSoon) return { ok: false, reason: "coming_soon" };

  const metric = key as ReportMetric;
  const has = config.metrics.includes(metric);
  if (has && config.metrics.length <= 1) {
    return { ok: false, reason: "last_locked" };
  }
  const next = applyMetricToggle(config, metric);
  if (!next) {
    return { ok: false, reason: has ? "last_locked" : "max" };
  }
  return { ok: true, ...next };
}

export function applyDimensionChange(
  config: ReportConfig,
  dimensions: ReportDimension[],
): ReportConfig {
  const dim1 = dimensions[0]!;
  const chartType =
    config.chartType &&
    config.chartType !== defaultChartType(config.dimensions[0]!)
      ? config.chartType
      : defaultChartType(dim1);
  const sortKey = isTimeDimension(dim1) ? dim1 : config.metrics[0]!;
  const sortDir = isTimeDimension(dim1) ? "asc" : "desc";
  return { ...config, dimensions, chartType, sortKey, sortDir };
}

export function filterCatalogBySearch(
  fields: FieldCatalogEntry[],
  query: string,
): FieldCatalogEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return fields;
  return fields.filter((f) => {
    const hay = `${f.label} ${f.chipLabel ?? ""} ${f.description}`.toLowerCase();
    return hay.includes(q);
  });
}

/** Visible (non-hidden) fields for a kind, optionally filtered by category + search. */
export function listPanelFields(opts: {
  kind: FieldKind;
  categoryId: string | "all";
  search: string;
  includeComingSoon?: boolean;
}): FieldCatalogEntry[] {
  const { kind, categoryId, search, includeComingSoon = true } = opts;
  let fields = FIELD_CATALOG.filter((f) => f.kind === kind && !f.hidden);
  if (!includeComingSoon) {
    fields = fields.filter((f) => !f.comingSoon);
  }
  if (categoryId !== "all") {
    fields = fields.filter((f) => f.categoryId === categoryId);
  }
  return filterCatalogBySearch(fields, search);
}

export function clearSelectionForKind(
  config: ReportConfig,
  kind: FieldKind,
): ReportConfig {
  if (kind === "dimension") {
    // Keep first dimension only.
    return applyDimensionChange(config, [config.dimensions[0]!]);
  }
  // Keep first metric only (last metric cannot be removed entirely).
  const first = config.metrics[0]!;
  const sortOnClearedMetric =
    !!config.sortKey &&
    config.metrics.includes(config.sortKey as ReportMetric) &&
    config.sortKey !== first;
  return {
    ...config,
    metrics: [first],
    sortKey: sortOnClearedMetric || !config.sortKey ? first : config.sortKey,
    sortDir: sortOnClearedMetric ? "desc" : config.sortDir,
  };
}
