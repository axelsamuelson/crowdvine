"use client";

import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ADMIN_REPORTS_OUTLINE_BUTTON_CLASS } from "@/lib/admin-form-styles";
import {
  DIMENSION_LABELS_SV,
  metricChipLabel,
  type ReportConfig,
  type ReportDimension,
  type ReportMetric,
} from "@/lib/analytics/v2/reports/config";
import {
  applyDimensionChange,
  toggleDimensionSelection,
  toggleMetricSelection,
} from "@/lib/analytics/v2/reports/data-panel-rules";

type Props = {
  config: ReportConfig;
  onChange: (next: ReportConfig) => void;
  onOpenPanel: () => void;
};

function Chip({
  label,
  onRemove,
  removeDisabled,
}: {
  label: string;
  onRemove: () => void;
  removeDisabled?: boolean;
}) {
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-md bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-700 dark:bg-zinc-800 dark:text-zinc-300">
      {label}
      <button
        type="button"
        className="inline-flex text-gray-500 hover:text-gray-900 disabled:cursor-not-allowed disabled:opacity-40 dark:hover:text-white"
        aria-label={`Ta bort ${label}`}
        disabled={removeDisabled}
        onClick={onRemove}
      >
        <X className="h-3 w-3" aria-hidden />
      </button>
    </span>
  );
}

export function ReportDataCard({ config, onChange, onOpenPanel }: Props) {
  function removeDimension(key: ReportDimension) {
    const result = toggleDimensionSelection(config.dimensions, key);
    if (!result.ok) return;
    onChange(applyDimensionChange(config, result.dimensions));
  }

  function removeMetric(key: ReportMetric) {
    const result = toggleMetricSelection(config, key);
    if (!result.ok) return;
    onChange({ ...config, ...result });
  }

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4 dark:border-[#1F1F23] dark:bg-[#0F0F12]">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1 space-y-3">
          <div className="flex min-w-0 flex-wrap items-center gap-3">
            <span className="w-24 shrink-0 text-xs font-medium uppercase tracking-widest text-zinc-500">
              Dimensioner
            </span>
            <div className="flex min-w-0 flex-wrap gap-1.5">
              {config.dimensions.map((d) => (
                <Chip
                  key={d}
                  label={DIMENSION_LABELS_SV[d]}
                  removeDisabled={config.dimensions.length <= 1}
                  onRemove={() => removeDimension(d)}
                />
              ))}
            </div>
            <span className="shrink-0 whitespace-nowrap text-xs tabular-nums text-gray-400">
              {config.dimensions.length} av 2
            </span>
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-3">
            <span className="w-24 shrink-0 text-xs font-medium uppercase tracking-widest text-zinc-500">
              Mått
            </span>
            <div className="flex min-w-0 flex-wrap gap-1.5">
              {config.metrics.map((m) => (
                <Chip
                  key={m}
                  label={metricChipLabel(m)}
                  removeDisabled={config.metrics.length <= 1}
                  onRemove={() => removeMetric(m)}
                />
              ))}
            </div>
            <span className="shrink-0 whitespace-nowrap text-xs tabular-nums text-gray-400">
              {config.metrics.length} av 5
            </span>
          </div>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className={ADMIN_REPORTS_OUTLINE_BUTTON_CLASS}
          onClick={onOpenPanel}
        >
          <Plus className="size-3.5" strokeWidth={2} aria-hidden />
          Lägg till data
        </Button>
      </div>
    </div>
  );
}
