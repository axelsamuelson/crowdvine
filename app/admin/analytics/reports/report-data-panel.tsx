"use client";

import { useEffect, useMemo, useState } from "react";
import { Clock, Search, X } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  ADMIN_PAGE_PRIMARY_BUTTON_CLASS,
  ADMIN_REPORTS_OUTLINE_BUTTON_CLASS,
} from "@/lib/admin-form-styles";
import { cn } from "@/lib/utils";
import {
  type ReportConfig,
  type ReportDimension,
  type ReportMetric,
} from "@/lib/analytics/v2/reports/config";
import {
  applyDimensionChange,
  clearSelectionForKind,
  dimensionDisableReason,
  listPanelFields,
  toggleDimensionSelection,
  toggleMetricSelection,
} from "@/lib/analytics/v2/reports/data-panel-rules";
import {
  categoriesFor,
  catalogEntryByKey,
  type FieldCatalogEntry,
  type FieldKind,
  type FieldTypeBadge,
} from "@/lib/analytics/v2/reports/field-catalog";
import { HowWeCountButton } from "../v2/how-we-count-panel";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  config: ReportConfig;
  onChange: (next: ReportConfig) => void;
  /** Initial segment when opening (e.g. metrics). */
  initialKind?: FieldKind;
};

/** Metric type badges only (dimensions show no badge). */
const METRIC_TYPE_BADGE: Partial<Record<FieldTypeBadge, string>> = {
  antal: "antal",
  kronor: "kronor",
  andel: "andel",
  tid: "tid",
};

function groupFields(fields: FieldCatalogEntry[]): {
  group: string | null;
  items: FieldCatalogEntry[];
}[] {
  const groups: { group: string | null; items: FieldCatalogEntry[] }[] = [];
  for (const f of fields) {
    const g = f.groupLabel ?? null;
    const last = groups[groups.length - 1];
    // Use category label as default group when no sub-group
    const categoryLabel =
      categoriesFor(f.kind).find((c) => c.id === f.categoryId)?.label ?? null;
    const heading = g ?? categoryLabel;
    if (last && last.group === heading) {
      last.items.push(f);
    } else {
      groups.push({ group: heading, items: [f] });
    }
  }
  return groups;
}

function DescriptionPane({
  field,
  variant,
}: {
  field: FieldCatalogEntry | null;
  /** Desktop column fills height; mobile sits under the list. */
  variant: "column" | "mobile";
}) {
  const metricBadge =
    field?.kind === "metric" ? METRIC_TYPE_BADGE[field.type] : undefined;

  const body = !field ? (
    <p className="text-sm text-gray-500 dark:text-zinc-400">
      Håll över eller välj ett fält för att se beskrivningen.
    </p>
  ) : (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-base font-semibold text-gray-900 dark:text-white">
          {field.label}
        </h3>
        {metricBadge ? (
          <span className="inline-flex rounded-md bg-gray-100 px-1.5 py-0.5 text-[11px] font-medium text-gray-600 dark:bg-zinc-800 dark:text-zinc-300">
            {metricBadge}
          </span>
        ) : null}
        {field.comingSoon ? (
          <span className="inline-flex items-center gap-1 rounded-md bg-gray-100 px-1.5 py-0.5 text-[11px] font-medium text-gray-500 dark:bg-zinc-800 dark:text-zinc-400">
            <Clock className="h-3 w-3" aria-hidden />
            Snart
          </span>
        ) : null}
      </div>
      <p className="text-sm leading-snug text-gray-600 dark:text-zinc-300">
        {field.description}
      </p>
      {field.exampleValues ? (
        <div>
          <p className="mb-1 text-xs font-medium uppercase tracking-widest text-zinc-500">
            Exempel på värden
          </p>
          <p className="text-xs text-gray-700 dark:text-zinc-300">
            {field.exampleValues}
          </p>
        </div>
      ) : null}
      <div className="pt-1">
        <HowWeCountButton labeled />
      </div>
    </>
  );

  if (variant === "column") {
    return (
      <aside className="hidden min-h-0 self-stretch flex-col space-y-3 overflow-y-auto border-l border-gray-200 bg-white p-4 dark:border-[#1F1F23] dark:bg-[#0F0F12] sm:flex">
        {body}
      </aside>
    );
  }

  return (
    <div className="space-y-3 border-t border-gray-200 bg-white p-4 dark:border-[#1F1F23] dark:bg-[#0F0F12] sm:hidden">
      {body}
    </div>
  );
}

export function ReportDataPanel({
  open,
  onOpenChange,
  config,
  onChange,
  initialKind = "dimension",
}: Props) {
  const [kind, setKind] = useState<FieldKind>(initialKind);
  const [categoryId, setCategoryId] = useState<string | "all">("all");
  const [search, setSearch] = useState("");
  const [focusedKey, setFocusedKey] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setKind(initialKind);
    setCategoryId("all");
    setSearch("");
    setFocusedKey(null);
  }, [open, initialKind]);

  const categories = categoriesFor(kind);
  const allLabel = kind === "dimension" ? "Alla dimensioner" : "Alla mått";

  const fields = useMemo(
    () =>
      listPanelFields({
        kind,
        categoryId,
        search,
        includeComingSoon: categoryId !== "all",
      }),
    [kind, categoryId, search],
  );

  const grouped = useMemo(() => groupFields(fields), [fields]);

  const focused =
    (focusedKey
      ? catalogEntryByKey(kind, focusedKey) ??
        fields.find((f) => f.key === focusedKey)
      : null) ??
    fields[0] ??
    null;

  const liveCount =
    kind === "dimension" ? config.dimensions.length : config.metrics.length;
  const liveMax = kind === "dimension" ? 2 : 5;

  const categoryCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of categories) {
      const n = listPanelFields({
        kind,
        categoryId: c.id,
        search: "",
        includeComingSoon: true,
      }).filter((f) => !f.comingSoon || c.comingSoon).length;
      map.set(c.id, c.comingSoon ? 0 : n);
    }
    const allLive = listPanelFields({
      kind,
      categoryId: "all",
      search: "",
      includeComingSoon: false,
    }).length;
    map.set("all", allLive);
    return map;
  }, [categories, kind]);

  function onToggleField(entry: FieldCatalogEntry) {
    if (entry.comingSoon || entry.hidden) return;
    if (kind === "dimension") {
      const result = toggleDimensionSelection(
        config.dimensions,
        entry.key,
      );
      if (!result.ok) return;
      onChange(applyDimensionChange(config, result.dimensions));
      return;
    }
    const result = toggleMetricSelection(config, entry.key);
    if (!result.ok) return;
    onChange({ ...config, ...result });
  }

  function isChecked(entry: FieldCatalogEntry): boolean {
    if (kind === "dimension") {
      return config.dimensions.includes(entry.key as ReportDimension);
    }
    return config.metrics.includes(entry.key as ReportMetric);
  }

  function rowDisabled(entry: FieldCatalogEntry): {
    disabled: boolean;
    hint: string | null;
  } {
    if (entry.comingSoon) {
      return { disabled: true, hint: "Snart" };
    }
    if (kind === "dimension") {
      const reason = dimensionDisableReason(config.dimensions, entry.key);
      if (reason === "time" && !isChecked(entry)) {
        return { disabled: true, hint: "Max en tidsdimension" };
      }
      if (
        !isChecked(entry) &&
        config.dimensions.length >= 2 &&
        reason === null
      ) {
        return { disabled: true, hint: "Max 2 dimensioner" };
      }
      if (isChecked(entry) && config.dimensions.length <= 1) {
        // Config requires ≥1 dimension — last selected dim cannot be cleared.
        return { disabled: true, hint: "Minst en dimension" };
      }
      return { disabled: false, hint: null };
    }
    if (isChecked(entry) && config.metrics.length <= 1) {
      // Config requires ≥1 metric — last selected metric cannot be cleared.
      return { disabled: true, hint: "Minst ett mått" };
    }
    if (!isChecked(entry) && config.metrics.length >= 5) {
      return { disabled: true, hint: "Max 5 mått" };
    }
    return { disabled: false, hint: null };
  }

  function selectCategory(id: string | "all") {
    const cat = id === "all" ? null : categories.find((c) => c.id === id);
    if (cat?.comingSoon) {
      setCategoryId(id);
      setFocusedKey(null);
      return;
    }
    setCategoryId(id);
  }

  const selectedSummary =
    kind === "dimension"
      ? config.dimensions
          .map((d) => catalogEntryByKey("dimension", d)?.label ?? d)
          .join(", ")
      : config.metrics
          .map((m) => catalogEntryByKey("metric", m)?.label ?? m)
          .join(", ");

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        showCloseButton={false}
        overlayClassName="bg-black/40"
        className="flex h-full w-full flex-col gap-0 overflow-hidden bg-white p-0 dark:bg-[#0F0F12] sm:max-w-[880px]"
      >
        <div className="border-b border-gray-200 p-4 dark:border-[#1F1F23]">
          <div className="flex items-start justify-between gap-3">
            <div>
              <SheetTitle className="text-lg font-bold text-gray-900 dark:text-white">
                Lägg till data
              </SheetTitle>
              <SheetDescription className="mt-0.5 text-xs text-gray-500 dark:text-zinc-400">
                Välj upp till 2 dimensioner och 5 mått. Rapporten uppdateras
                direkt.
              </SheetDescription>
            </div>
            <button
              type="button"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-gray-600 hover:bg-gray-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
              aria-label="Stäng"
              onClick={() => onOpenChange(false)}
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>

          <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="inline-flex h-9 shrink-0 overflow-hidden rounded-md border border-gray-200 dark:border-[#1F1F23]">
              {(
                [
                  ["dimension", "Dimensioner", config.dimensions.length, 2],
                  ["metric", "Mått", config.metrics.length, 5],
                ] as const
              ).map(([k, label, n, max]) => (
                <button
                  key={k}
                  type="button"
                  className={cn(
                    "px-3 text-sm leading-9",
                    kind === k
                      ? "bg-gray-900 text-white dark:bg-white dark:text-gray-900"
                      : "bg-white text-gray-700 dark:bg-[#0F0F12] dark:text-gray-300",
                  )}
                  onClick={() => {
                    setKind(k);
                    setCategoryId("all");
                    setFocusedKey(null);
                    setSearch("");
                  }}
                >
                  {label}{" "}
                  <span
                    className={cn(
                      "ml-1 text-xs tabular-nums",
                      kind === k
                        ? "text-gray-300 dark:text-gray-500"
                        : "text-gray-400",
                    )}
                  >
                    {n}/{max}
                  </span>
                </button>
              ))}
            </div>
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400"
                aria-hidden
              />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={
                  kind === "dimension" ? "Sök dimensioner" : "Sök mått"
                }
                className="h-9 border-gray-200 bg-white pl-9 text-sm dark:border-[#1F1F23] dark:bg-[#0F0F12]"
                aria-label={
                  kind === "dimension" ? "Sök dimensioner" : "Sök mått"
                }
              />
            </div>
          </div>
        </div>

        {/* Mobile category chips — soft right fade signals horizontal scroll */}
        <div className="relative border-b border-gray-200 sm:hidden dark:border-[#1F1F23]">
          <div className="flex gap-2 overflow-x-auto p-3 pr-8">
            <button
              type="button"
              className={cn(
                "shrink-0 rounded-md px-3 py-1.5 text-sm",
                categoryId === "all"
                  ? "bg-gray-100 font-medium text-gray-900 dark:bg-zinc-800 dark:text-white"
                  : "text-gray-700 dark:text-gray-300",
              )}
              onClick={() => selectCategory("all")}
            >
              {allLabel}
            </button>
            {categories.map((c) => (
              <button
                key={c.id}
                type="button"
                className={cn(
                  "inline-flex shrink-0 items-center gap-1 rounded-md px-3 py-1.5 text-sm",
                  categoryId === c.id
                    ? "bg-gray-100 font-medium text-gray-900 dark:bg-zinc-800 dark:text-white"
                    : c.comingSoon
                      ? "text-gray-400"
                      : "text-gray-700 dark:text-gray-300",
                )}
                onClick={() => selectCategory(c.id)}
              >
                {c.label}
                {c.comingSoon ? (
                  <span className="rounded-md bg-gray-100 px-1.5 py-0.5 text-[11px] font-medium text-gray-500 dark:bg-zinc-800">
                    Snart
                  </span>
                ) : null}
              </button>
            ))}
          </div>
          <div
            aria-hidden
            className="pointer-events-none absolute inset-y-0 right-0 z-10 w-14 bg-gradient-to-l from-white from-30% via-white/90 to-transparent dark:from-[#0F0F12] dark:via-[#0F0F12]/90"
          />
        </div>

        <div className="grid min-h-0 flex-1 grid-cols-1 sm:grid-cols-[200px_minmax(0,1fr)_260px]">
          {/* Desktop categories */}
          <div className="hidden space-y-0.5 overflow-y-auto border-r border-gray-200 p-3 sm:block dark:border-[#1F1F23]">
            <button
              type="button"
              className={cn(
                "flex w-full items-center justify-between rounded-md px-3 py-2 text-sm",
                categoryId === "all"
                  ? "bg-gray-100 font-medium text-gray-900 dark:bg-zinc-800 dark:text-white"
                  : "text-gray-700 dark:text-gray-300",
              )}
              onClick={() => selectCategory("all")}
            >
              <span>{allLabel}</span>
              <span className="text-xs tabular-nums text-gray-400">
                {categoryCounts.get("all") ?? 0}
              </span>
            </button>
            {categories.map((c) => (
              <button
                key={c.id}
                type="button"
                className={cn(
                  "flex w-full items-center justify-between rounded-md px-3 py-2 text-sm",
                  categoryId === c.id
                    ? "bg-gray-100 font-medium text-gray-900 dark:bg-zinc-800 dark:text-white"
                    : c.comingSoon
                      ? "text-gray-400"
                      : "text-gray-700 dark:text-gray-300",
                )}
                onClick={() => selectCategory(c.id)}
              >
                <span>{c.label}</span>
                {c.comingSoon ? (
                  <span className="inline-flex items-center gap-1 rounded-md bg-gray-100 px-1.5 py-0.5 text-[11px] font-medium text-gray-500 dark:bg-zinc-800 dark:text-zinc-400">
                    <Clock className="h-3 w-3" aria-hidden />
                    Snart
                  </span>
                ) : (
                  <span className="text-xs tabular-nums text-gray-400">
                    {categoryCounts.get(c.id) ?? 0}
                  </span>
                )}
              </button>
            ))}
          </div>

          <div className="min-h-0 space-y-4 overflow-y-auto p-3">
            {grouped.length === 0 ? (
              <p className="px-2 text-sm text-gray-500">Inga träffar.</p>
            ) : (
              grouped.map((g) => (
                <div key={g.group ?? "default"}>
                  {g.group ? (
                    <p className="mb-1 px-2 text-xs font-medium uppercase tracking-widest text-zinc-500">
                      {g.group}
                    </p>
                  ) : null}
                  <div className="space-y-0.5">
                    {g.items.map((entry) => {
                      const checked = isChecked(entry);
                      const { disabled, hint } = rowDisabled(entry);
                      const active = focused?.key === entry.key;
                      // Min-required lock: selected last dim/metric — hint only, no grey label.
                      const minRequiredLock =
                        checked &&
                        (hint === "Minst en dimension" ||
                          hint === "Minst ett mått");
                      const greyRow =
                        entry.comingSoon || (disabled && !minRequiredLock);
                      return (
                        <label
                          key={entry.key}
                          className={cn(
                            "flex cursor-pointer items-center gap-3 rounded-md px-2 py-1.5",
                            active && "bg-gray-100 dark:bg-zinc-800",
                            disabled && "cursor-not-allowed",
                            greyRow && "opacity-50",
                          )}
                          onMouseEnter={() => setFocusedKey(entry.key)}
                          onFocus={() => setFocusedKey(entry.key)}
                          onClick={() => setFocusedKey(entry.key)}
                        >
                          <Checkbox
                            checked={checked}
                            disabled={disabled || !!entry.comingSoon}
                            onCheckedChange={() => onToggleField(entry)}
                            aria-label={entry.label}
                            className={cn(
                              // Override shadcn bg-background (glares white in admin dark).
                              "!border-gray-300 !bg-white dark:!border-zinc-600 dark:!bg-transparent",
                              "data-[state=checked]:!border-gray-900 data-[state=checked]:!bg-gray-900 data-[state=checked]:!text-white",
                              "dark:data-[state=checked]:!border-zinc-100 dark:data-[state=checked]:!bg-zinc-100 dark:data-[state=checked]:!text-zinc-900",
                              // Keep last required selection visually solid while disabled.
                              minRequiredLock && "disabled:!opacity-100",
                            )}
                          />
                          <span
                            className={cn(
                              "text-sm",
                              checked
                                ? "font-medium text-gray-900 dark:text-white"
                                : "text-gray-800 dark:text-zinc-200",
                            )}
                          >
                            {entry.label}
                          </span>
                          {entry.comingSoon ? (
                            <span className="ml-auto text-xs text-gray-500">
                              Snart
                            </span>
                          ) : hint ? (
                            <span className="ml-auto text-xs text-gray-500">
                              {hint}
                            </span>
                          ) : null}
                        </label>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>

          <DescriptionPane field={focused} variant="column" />
        </div>

        <DescriptionPane field={focused} variant="mobile" />

        <div className="sticky bottom-0 flex flex-shrink-0 items-center justify-between gap-3 border-t border-gray-200 bg-white p-3 dark:border-[#1F1F23] dark:bg-[#0F0F12]">
          <p className="min-w-0 truncate text-xs text-gray-500 dark:text-zinc-400">
            {selectedSummary
              ? `${selectedSummary} valt · ${liveCount} av ${liveMax}`
              : `${liveCount} av ${liveMax}`}
          </p>
          <div className="flex shrink-0 gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className={ADMIN_REPORTS_OUTLINE_BUTTON_CLASS}
              onClick={() => onChange(clearSelectionForKind(config, kind))}
            >
              Rensa val
            </Button>
            <Button
              type="button"
              size="sm"
              className={ADMIN_PAGE_PRIMARY_BUTTON_CLASS}
              onClick={() => onOpenChange(false)}
            >
              Klar
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
