"use client";

import { useEffect, useMemo, useState } from "react";
import { Filter, X } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Label } from "@/components/ui/label";
import { CHANNEL_LABELS, DEVICE_LABELS } from "@/lib/analytics/v2/labels";
import {
  resolveDateRange,
  type ReportConfig,
} from "@/lib/analytics/v2/reports/config";
import {
  areReportDatesReady,
  commitReportDateInput,
} from "@/lib/analytics/v2/reports/date-validation";
import { ReportDataCard } from "./report-data-card";
import { ReportDataPanel } from "./report-data-panel";
import { ADMIN_REPORTS_OUTLINE_BUTTON_CLASS } from "@/lib/admin-form-styles";
import { Button } from "@/components/ui/button";

const selectClass =
  "h-9 rounded-md border border-gray-200 bg-white px-2 text-sm text-gray-900 dark:border-[#1F1F23] dark:bg-[#0F0F12] dark:text-white";

type Props = {
  config: ReportConfig;
  onChange: (next: ReportConfig) => void;
  /** When false, drafts with invalid dates do not propagate to parent (no query). */
  onDatesReadyChange?: (ready: boolean) => void;
  dataPanelOpen: boolean;
  onDataPanelOpenChange: (open: boolean) => void;
};

type Chip = { key: string; label: string; clear: () => void };

export function ReportConfigBar({
  config,
  onChange,
  onDatesReadyChange,
  dataPanelOpen,
  onDataPanelOpenChange,
}: Props) {
  const [filterOpen, setFilterOpen] = useState(false);
  const [fromDraft, setFromDraft] = useState(config.from);
  const [toDraft, setToDraft] = useState(config.to);
  const [fromError, setFromError] = useState<string | null>(null);
  const [toError, setToError] = useState<string | null>(null);

  useEffect(() => {
    setFromDraft(config.from);
    setToDraft(config.to);
    setFromError(null);
    setToError(null);
  }, [config.from, config.to]);

  useEffect(() => {
    onDatesReadyChange?.(areReportDatesReady(fromDraft, toDraft));
  }, [fromDraft, toDraft, onDatesReadyChange]);

  function applyPreset(preset: "last_28" | "last_30" | "since_earliest") {
    const range = resolveDateRange(preset);
    onChange({ ...config, ...range });
  }

  function commitFrom() {
    const result = commitReportDateInput(fromDraft);
    if (!result.ok) {
      setFromError(result.error);
      return;
    }
    setFromError(null);
    if (result.value !== fromDraft) setFromDraft(result.value);
    const range = resolveDateRange("custom", result.value, config.to);
    onChange({ ...config, ...range });
  }

  function commitTo() {
    const result = commitReportDateInput(toDraft);
    if (!result.ok) {
      setToError(result.error);
      return;
    }
    setToError(null);
    if (result.value !== toDraft) setToDraft(result.value);
    const range = resolveDateRange("custom", config.from, result.value);
    onChange({ ...config, ...range });
  }

  const chips: Chip[] = useMemo(() => {
    const out: Chip[] = [];
    if (config.market === "SE") {
      out.push({
        key: "market",
        label: "Marknad: Sverige",
        clear: () => onChange({ ...config, market: "all" }),
      });
    } else if (config.market === "other") {
      out.push({
        key: "market",
        label: "Marknad: Övriga",
        clear: () => onChange({ ...config, market: "all" }),
      });
    } else if (config.market === "unknown") {
      out.push({
        key: "market",
        label: "Marknad: Okänt land",
        clear: () => onChange({ ...config, market: "all" }),
      });
    }
    if (config.channel) {
      out.push({
        key: "channel",
        label: `Kanal: ${CHANNEL_LABELS[config.channel] ?? config.channel}`,
        clear: () => onChange({ ...config, channel: null }),
      });
    }
    if (config.device) {
      out.push({
        key: "device",
        label: `Enhet: ${DEVICE_LABELS[config.device] ?? config.device}`,
        clear: () => onChange({ ...config, device: null }),
      });
    }
    if (config.invited === "exclude") {
      out.push({
        key: "invited",
        label: "Inbjudna: Exkludera",
        clear: () => onChange({ ...config, invited: "include" }),
      });
    } else if (config.invited === "only") {
      out.push({
        key: "invited",
        label: "Inbjudna: Bara inbjudna",
        clear: () => onChange({ ...config, invited: "include" }),
      });
    }
    return out;
  }, [config, onChange]);

  const filterCount = chips.length;

  function clearAllFilters() {
    onChange({
      ...config,
      market: "all",
      channel: null,
      device: null,
      invited: "include",
    });
  }

  return (
    <>
      <div className="space-y-3">
        <ReportDataCard
          config={config}
          onChange={onChange}
          onOpenPanel={() => onDataPanelOpenChange(true)}
        />

        {/*
          Desktop (sm+): one control row — Från, Till, Snabbval, Jämför, Filter.
          Mobile (390): Från|Till full width, Snabbval|Jämför, Filter below.
        */}
        <div className="space-y-2">
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-nowrap sm:items-end sm:gap-2">
            <div className="grid grid-cols-2 gap-2 sm:contents">
              <div className="flex min-w-0 flex-col gap-1 sm:w-[140px] sm:shrink-0">
                <Label
                  htmlFor="report-date-from"
                  className="text-xs text-gray-500 dark:text-zinc-400"
                >
                  Från
                </Label>
                <input
                  id="report-date-from"
                  className={`${selectClass} w-full font-sans tabular-nums ${
                    fromError ? "border-red-300 ring-1 ring-red-200" : ""
                  }`}
                  value={fromDraft}
                  onChange={(e) => {
                    setFromDraft(e.target.value);
                    setFromError(null);
                  }}
                  onBlur={commitFrom}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") commitFrom();
                  }}
                  placeholder="ÅÅÅÅ-MM-DD"
                  aria-invalid={!!fromError}
                />
                {fromError ? (
                  <span className="text-xs text-red-700 dark:text-red-400">
                    {fromError}
                  </span>
                ) : null}
              </div>

              <div className="flex min-w-0 flex-col gap-1 sm:w-[140px] sm:shrink-0">
                <Label
                  htmlFor="report-date-to"
                  className="text-xs text-gray-500 dark:text-zinc-400"
                >
                  Till
                </Label>
                <input
                  id="report-date-to"
                  className={`${selectClass} w-full font-sans tabular-nums ${
                    toError ? "border-red-300 ring-1 ring-red-200" : ""
                  }`}
                  value={toDraft}
                  onChange={(e) => {
                    setToDraft(e.target.value);
                    setToError(null);
                  }}
                  onBlur={commitTo}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") commitTo();
                  }}
                  placeholder="ÅÅÅÅ-MM-DD"
                  aria-invalid={!!toError}
                />
                {toError ? (
                  <span className="text-xs text-red-700 dark:text-red-400">
                    {toError}
                  </span>
                ) : null}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:contents">
              <label className="flex min-w-0 flex-col gap-1 text-xs text-gray-500 sm:shrink-0">
                Snabbval
                <select
                  className={`${selectClass} w-full sm:w-auto`}
                  value={config.datePreset}
                  onChange={(e) => {
                    const v = e.target.value as
                      | "last_28"
                      | "last_30"
                      | "since_earliest"
                      | "custom";
                    if (v === "custom") return;
                    applyPreset(v);
                  }}
                >
                  <option value="last_28">Senaste 28 dagarna</option>
                  <option value="last_30">Senaste 30 dagarna</option>
                  <option value="since_earliest">Sedan 2026-08-07</option>
                  <option value="custom">Eget intervall</option>
                </select>
              </label>

              <button
                type="button"
                disabled
                className="inline-flex h-9 w-full items-center justify-center gap-2 self-end rounded-md border border-gray-200 bg-white px-3 text-sm text-gray-400 sm:w-auto sm:justify-start dark:border-[#1F1F23] dark:bg-[#0F0F12]"
                title="Jämförelse kommer i fas 2"
              >
                Jämför: ingen
                <span className="inline-flex rounded-md bg-gray-100 px-1.5 py-0.5 text-[11px] font-medium text-gray-500 dark:bg-zinc-800 dark:text-zinc-400">
                  Fas 2
                </span>
              </button>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              className={`${ADMIN_REPORTS_OUTLINE_BUTTON_CLASS} h-9 w-full shrink-0 sm:w-auto`}
              onClick={() => setFilterOpen(true)}
            >
              <Filter className="size-3.5" strokeWidth={2} aria-hidden />
              Filter{filterCount > 0 ? ` (${filterCount})` : ""}
            </Button>
          </div>

          {chips.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              {chips.map((chip) => (
                <span
                  key={chip.key}
                  className="inline-flex h-9 items-center gap-1.5 rounded-md border border-gray-200 bg-gray-50 px-3 text-sm dark:border-[#1F1F23] dark:bg-zinc-900/70"
                >
                  {chip.label}
                  <button
                    type="button"
                    className="text-gray-500 hover:text-gray-900 dark:hover:text-white"
                    aria-label={`Ta bort ${chip.label}`}
                    onClick={chip.clear}
                  >
                    <X className="h-3.5 w-3.5" aria-hidden />
                  </button>
                </span>
              ))}
              <button
                type="button"
                className="h-9 text-xs text-gray-600 underline dark:text-zinc-400"
                onClick={clearAllFilters}
              >
                Rensa alla
              </button>
            </div>
          ) : null}
        </div>
      </div>

      <Sheet open={filterOpen} onOpenChange={setFilterOpen}>
        <SheetContent
          side="right"
          className="bg-white dark:bg-[#0F0F12] sm:max-w-md"
        >
          <SheetHeader>
            <SheetTitle>Filter</SheetTitle>
          </SheetHeader>
          <div className="mt-4 space-y-3">
            <label className="flex flex-col gap-1 text-xs text-gray-500">
              Marknad
              <select
                className={selectClass}
                value={config.market}
                onChange={(e) =>
                  onChange({ ...config, market: e.target.value })
                }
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
          </div>
        </SheetContent>
      </Sheet>

      <ReportDataPanel
        open={dataPanelOpen}
        onOpenChange={onDataPanelOpenChange}
        config={config}
        onChange={onChange}
      />
    </>
  );
}
