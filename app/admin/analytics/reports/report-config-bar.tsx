"use client";

import { useMemo, useState } from "react";
import { Filter } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { CHANNEL_LABELS, DEVICE_LABELS } from "@/lib/analytics/v2/labels";
import {
  DIMENSION_LABELS_SV,
  METRIC_LABELS_SV,
  defaultChartType,
  resolveDateRange,
  type ReportChartType,
  type ReportConfig,
} from "@/lib/analytics/v2/reports/config";
import { ReportDataCard } from "./report-data-card";
import { ReportDataPanel } from "./report-data-panel";

const selectClass =
  "h-9 rounded-md border border-gray-200 bg-white px-2 text-sm text-gray-900 dark:border-[#1F1F23] dark:bg-[#0F0F12] dark:text-white";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

type Props = {
  config: ReportConfig;
  onChange: (next: ReportConfig) => void;
};

function ControlFields({
  config,
  onChange,
  compact,
}: Props & { compact?: boolean }) {
  const dim1 = config.dimensions[0]!;

  function applyPreset(preset: "last_28" | "last_30" | "since_earliest") {
    const range = resolveDateRange(preset);
    onChange({ ...config, ...range });
  }

  function commitDate(field: "from" | "to", draft: string) {
    if (!ISO_DATE.test(draft)) return;
    const range = resolveDateRange(
      "custom",
      field === "from" ? draft : config.from,
      field === "to" ? draft : config.to,
    );
    onChange({ ...config, ...range });
  }

  return (
    <div
      className={
        compact ? "space-y-3" : "flex flex-wrap items-end gap-3"
      }
    >
      <label className="flex flex-col gap-1 text-xs text-gray-500">
        Sajt
        <select
          className={selectClass}
          value={config.site}
          onChange={(e) =>
            onChange({
              ...config,
              site: e.target.value as "pact" | "dirtywine",
            })
          }
        >
          <option value="pact">PACT</option>
          <option value="dirtywine">Dirty Wine</option>
        </select>
      </label>

      <label className="flex flex-col gap-1 text-xs text-gray-500">
        Från
        <input
          className={`${selectClass} font-mono tabular-nums`}
          value={config.from}
          onChange={(e) =>
            onChange({
              ...config,
              from: e.target.value,
              datePreset: "custom",
            })
          }
          onBlur={(e) => commitDate("from", e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              commitDate("from", (e.target as HTMLInputElement).value);
            }
          }}
          placeholder="ÅÅÅÅ-MM-DD"
        />
      </label>
      <label className="flex flex-col gap-1 text-xs text-gray-500">
        Till
        <input
          className={`${selectClass} font-mono tabular-nums`}
          value={config.to}
          onChange={(e) =>
            onChange({
              ...config,
              to: e.target.value,
              datePreset: "custom",
            })
          }
          onBlur={(e) => commitDate("to", e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              commitDate("to", (e.target as HTMLInputElement).value);
            }
          }}
          placeholder="ÅÅÅÅ-MM-DD"
        />
      </label>

      <div className="flex flex-wrap gap-1 self-end pb-0.5">
        <button
          type="button"
          className="text-xs text-gray-600 underline dark:text-gray-400"
          onClick={() => applyPreset("last_28")}
        >
          Senaste 28 dagarna
        </button>
        <button
          type="button"
          className="text-xs text-gray-600 underline dark:text-gray-400"
          onClick={() => applyPreset("last_30")}
        >
          Senaste 30 dagarna
        </button>
        <button
          type="button"
          className="text-xs text-gray-600 underline dark:text-gray-400"
          onClick={() => applyPreset("since_earliest")}
        >
          Sedan 2026-08-07
        </button>
      </div>

      <label className="flex flex-col gap-1 text-xs text-gray-500">
        Marknad
        <select
          className={selectClass}
          value={config.market}
          onChange={(e) => onChange({ ...config, market: e.target.value })}
        >
          <option value="all">Alla</option>
          <option value="SE">Sverige</option>
          <option value="other">Övriga</option>
          <option value="unknown">Okänt land</option>
        </select>
      </label>

      <label className="flex flex-col gap-1 text-xs text-gray-500">
        Kanal
        <select
          className={selectClass}
          value={config.channel ?? "all"}
          onChange={(e) =>
            onChange({
              ...config,
              channel: e.target.value === "all" ? null : e.target.value,
            })
          }
        >
          <option value="all">Alla</option>
          {Object.entries(CHANNEL_LABELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-1 text-xs text-gray-500">
        Enhet
        <select
          className={selectClass}
          value={config.device ?? "all"}
          onChange={(e) =>
            onChange({
              ...config,
              device:
                e.target.value === "all"
                  ? null
                  : (e.target.value as "mobile" | "desktop" | "tablet"),
            })
          }
        >
          <option value="all">Alla</option>
          {Object.entries(DEVICE_LABELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-1 text-xs text-gray-500">
        Inbjudna vänner
        <select
          className={selectClass}
          value={config.invited}
          onChange={(e) =>
            onChange({
              ...config,
              invited: e.target.value as "include" | "exclude" | "only",
            })
          }
        >
          <option value="include">Inkludera</option>
          <option value="exclude">Exkludera</option>
          <option value="only">Bara inbjudna</option>
        </select>
      </label>

      <label className="flex flex-col gap-1 text-xs text-gray-500">
        Sortering
        <select
          className={selectClass}
          value={config.sortKey ?? dim1}
          onChange={(e) => onChange({ ...config, sortKey: e.target.value })}
        >
          <option value={dim1}>{DIMENSION_LABELS_SV[dim1]}</option>
          {config.metrics.map((m) => (
            <option key={m} value={m}>
              {METRIC_LABELS_SV[m]}
            </option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-1 text-xs text-gray-500">
        Riktning
        <select
          className={selectClass}
          value={config.sortDir ?? "desc"}
          onChange={(e) =>
            onChange({
              ...config,
              sortDir: e.target.value as "asc" | "desc",
            })
          }
        >
          <option value="asc">Stigande</option>
          <option value="desc">Fallande</option>
        </select>
      </label>

      <label className="flex flex-col gap-1 text-xs text-gray-500">
        Graftyp
        <select
          className={selectClass}
          value={config.chartType ?? defaultChartType(dim1)}
          onChange={(e) =>
            onChange({
              ...config,
              chartType: e.target.value as ReportChartType,
            })
          }
        >
          <option value="line">Linje</option>
          <option value="bar">Stapel</option>
          <option value="bar_horizontal">Liggande stapel</option>
        </select>
      </label>
    </div>
  );
}

export function ReportConfigBar({ config, onChange }: Props) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [dataPanelOpen, setDataPanelOpen] = useState(false);
  const filterCount = useMemo(() => {
    let n = 0;
    if (config.market !== "all") n += 1;
    if (config.channel) n += 1;
    if (config.device) n += 1;
    if (config.invited !== "include") n += 1;
    return n;
  }, [config]);

  return (
    <>
      <div className="space-y-3">
        <ReportDataCard
          config={config}
          onChange={onChange}
          onOpenPanel={() => setDataPanelOpen(true)}
        />

        <div className="hidden rounded-xl border border-gray-200 bg-white p-3 dark:border-[#1F1F23] dark:bg-[#0F0F12] lg:block">
          <ControlFields config={config} onChange={onChange} />
        </div>

        <div className="lg:hidden">
          <button
            type="button"
            className="inline-flex h-9 items-center gap-2 rounded-md border border-gray-200 bg-white px-3 text-sm dark:border-[#1F1F23] dark:bg-[#0F0F12]"
            onClick={() => setMobileOpen(true)}
          >
            <Filter className="h-4 w-4" />
            Konfiguration{filterCount > 0 ? ` (${filterCount})` : ""}
          </button>
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetContent side="bottom" className="max-h-[85vh] overflow-y-auto">
              <SheetHeader>
                <SheetTitle>Rapportkonfiguration</SheetTitle>
              </SheetHeader>
              <div className="mt-4">
                <ControlFields config={config} onChange={onChange} compact />
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>

      <ReportDataPanel
        open={dataPanelOpen}
        onOpenChange={setDataPanelOpen}
        config={config}
        onChange={onChange}
      />
    </>
  );
}
