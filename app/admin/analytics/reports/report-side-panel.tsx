"use client";

import type { ReactNode } from "react";
import { ChevronRight, PanelRight } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  DIMENSION_LABELS_SV,
  METRIC_LABELS_SV,
  defaultChartType,
  formatDateRangeLabel,
  isTimeDimension,
  type ReportChartType,
  type ReportConfig,
} from "@/lib/analytics/v2/reports/config";
import { CHANNEL_LABELS, DEVICE_LABELS } from "@/lib/analytics/v2/labels";
import { HowWeCountButton } from "../v2/how-we-count-panel";
import { Input } from "@/components/ui/input";

const selectClass =
  "h-9 w-full rounded-md border border-gray-200 bg-white px-2 text-sm text-gray-900 dark:border-[#1F1F23] dark:bg-[#0F0F12] dark:text-white";

const PANEL_TOGGLE_CLASS =
  "inline-flex h-7 w-7 items-center justify-center rounded-md text-gray-500 hover:bg-gray-100 hover:text-gray-900 dark:hover:bg-zinc-800 dark:hover:text-white";

type Props = {
  config: ReportConfig;
  onChange: (next: ReportConfig) => void;
  onOpenDataPanel: () => void;
  onHide: () => void;
  name: string;
  onNameChange: (name: string) => void;
};

function DataRow({
  label,
  value,
  onClick,
  muted,
}: {
  label: string;
  value: ReactNode;
  onClick?: () => void;
  muted?: boolean;
}) {
  const Comp = onClick ? "button" : "div";
  return (
    <Comp
      type={onClick ? "button" : undefined}
      className="flex w-full items-center justify-between px-4 py-3 text-left"
      onClick={onClick}
    >
      <div>
        <p className="text-xs text-gray-500 dark:text-zinc-400">{label}</p>
        <p
          className={`mt-0.5 text-sm ${
            muted
              ? "text-gray-400 dark:text-zinc-500"
              : "text-gray-900 dark:text-zinc-100"
          }`}
        >
          {value}
        </p>
      </div>
      {onClick ? (
        <ChevronRight className="h-4 w-4 shrink-0 text-gray-400" aria-hidden />
      ) : null}
    </Comp>
  );
}

function siteLabel(site: ReportConfig["site"]): string {
  return site === "dirtywine" ? "Dirty Wine" : "PACT";
}

function filterSummary(config: ReportConfig): string {
  const parts: string[] = [];
  if (config.market === "SE") parts.push("Sverige");
  else if (config.market === "other") parts.push("Övriga");
  else if (config.market === "unknown") parts.push("Okänt land");
  if (config.channel) {
    parts.push(CHANNEL_LABELS[config.channel] ?? config.channel);
  }
  if (config.device) {
    parts.push(DEVICE_LABELS[config.device] ?? config.device);
  }
  if (config.invited === "exclude") parts.push("Exkl. inbjudna");
  if (config.invited === "only") parts.push("Bara inbjudna");
  return parts.length ? parts.join(" · ") : "Inga filter";
}

function dimsMetricsSummary(config: ReportConfig): string {
  const dims = config.dimensions
    .map((d) => DIMENSION_LABELS_SV[d])
    .join(" × ");
  const n = config.metrics.length;
  return `${dims} och ${n} mått`;
}

export function ReportSidePanel({
  config,
  onChange,
  onOpenDataPanel,
  onHide,
  name,
  onNameChange,
}: Props) {
  const dim1 = config.dimensions[0]!;
  const chartType = config.chartType ?? defaultChartType(dim1);

  return (
    <aside className="sticky top-0 flex h-[calc(100dvh-4rem)] w-[320px] shrink-0 flex-col overflow-y-auto border-l border-gray-200 bg-white dark:border-[#1F1F23] dark:bg-[#0F0F12]">
      <Tabs defaultValue="data" className="flex min-h-0 flex-1 flex-col">
        <div className="flex items-center border-b border-gray-200 pl-2 pr-3 dark:border-[#1F1F23]">
          <TabsList className="h-auto flex-1 justify-start gap-0 rounded-none border-0 bg-transparent p-0">
            {(
              [
                ["data", "Data"],
                ["diagram", "Diagram"],
                ["tabell", "Tabell"],
                ["allmant", "Allmänt"],
              ] as const
            ).map(([value, label]) => (
              <TabsTrigger
                key={value}
                value={value}
                className="rounded-none border-b-2 border-transparent px-3 py-3 text-sm text-gray-500 shadow-none data-[state=active]:border-gray-900 data-[state=active]:bg-transparent data-[state=active]:font-medium data-[state=active]:text-gray-900 data-[state=active]:shadow-none dark:text-zinc-400 dark:data-[state=active]:border-white dark:data-[state=active]:text-white"
              >
                {label}
              </TabsTrigger>
            ))}
          </TabsList>
          <button
            type="button"
            className={PANEL_TOGGLE_CLASS}
            aria-label="Dölj inställningar"
            title="Dölj inställningar"
            onClick={onHide}
          >
            <PanelRight className="h-4 w-4" aria-hidden />
          </button>
        </div>

        <TabsContent value="data" className="mt-0 flex-1 overflow-y-auto">
          <div className="divide-y divide-gray-100 dark:divide-zinc-800">
            <DataRow
              label="Dimensioner och mått"
              value={dimsMetricsSummary(config)}
              onClick={onOpenDataPanel}
            />
            <DataRow label="Sajt" value={siteLabel(config.site)} />
            <DataRow
              label="Period"
              value={formatDateRangeLabel(config)}
            />
            <DataRow
              label="Jämförelse"
              muted
              value={
                <>
                  Ingen{" "}
                  <span className="ml-1 inline-flex rounded-md bg-gray-100 px-1.5 py-0.5 text-[11px] font-medium text-gray-500 dark:bg-zinc-800 dark:text-zinc-400">
                    Fas 2
                  </span>
                </>
              }
            />
            <DataRow label="Filter" value={filterSummary(config)} />
            <DataRow label="Datakvalitet" value="Bottfilter på" />
          </div>
          <div className="space-y-2 border-t border-gray-100 p-4 dark:border-zinc-800">
            <p className="text-xs text-gray-500 dark:text-zinc-400">
              Rena besök = efter bot- och förhandsladdningsfilter. Köp =
              reservation (ej testköp), kopplad via session.
            </p>
            <HowWeCountButton labeled />
          </div>
        </TabsContent>

        <TabsContent value="diagram" className="mt-0 space-y-4 p-4">
          <label className="flex flex-col gap-1 text-xs text-gray-500">
            Graftyp
            <select
              className={selectClass}
              value={chartType}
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
          <p className="text-xs text-gray-500 dark:text-zinc-400">
            Dubbel axel aktiveras automatiskt när antal blandas med andelar
            eller kronor.
          </p>
        </TabsContent>

        <TabsContent value="tabell" className="mt-0 space-y-4 p-4">
          <label className="flex flex-col gap-1 text-xs text-gray-500">
            Sortering
            <select
              className={selectClass}
              value={config.sortKey ?? dim1}
              onChange={(e) =>
                onChange({ ...config, sortKey: e.target.value })
              }
            >
              <option value={dim1}>{DIMENSION_LABELS_SV[dim1]}</option>
              {config.dimensions[1] ? (
                <option value={config.dimensions[1]}>
                  {DIMENSION_LABELS_SV[config.dimensions[1]]}
                </option>
              ) : null}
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
              value={config.sortDir ?? (isTimeDimension(dim1) ? "asc" : "desc")}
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
          <p className="text-xs text-gray-500 dark:text-zinc-400">
            Gråa rader under 30 besök (alltid på). Totalraden visas överst som
            &quot;Hela urvalet&quot;.
          </p>
        </TabsContent>

        <TabsContent value="allmant" className="mt-0 space-y-4 p-4">
          <label className="flex flex-col gap-1 text-xs text-gray-500">
            Namn
            <Input
              value={name}
              onChange={(e) => onNameChange(e.target.value.slice(0, 120))}
              className="h-9"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-gray-500">
            Beskrivning
            <Input
              value={config.description ?? ""}
              onChange={(e) =>
                onChange({
                  ...config,
                  description: e.target.value.slice(0, 500) || undefined,
                })
              }
              placeholder="Valfritt"
              className="h-9"
            />
          </label>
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
        </TabsContent>
      </Tabs>
    </aside>
  );
}
