"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BarChart3, MoreHorizontal, Plus, Search } from "lucide-react";
import { ReportsShell } from "./reports-shell";
import { ScrollTable } from "../v2/scroll-table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  ADMIN_PAGE_PRIMARY_BUTTON_CLASS,
  ADMIN_REPORTS_OUTLINE_BUTTON_CLASS,
} from "@/lib/admin-form-styles";
import { formatStockholmDateTimeClock } from "@/lib/analytics/stockholm-time";
import {
  formatDateRangeLabel,
  formatDimensionsLabel,
  type ReportConfig,
} from "@/lib/analytics/v2/reports/config";
import {
  filterReportList,
  metricChipLabels,
  partitionReportList,
  type ReportListEntry,
  type ReportListTab,
} from "@/lib/analytics/v2/reports/list-filter";
import { getStandardReportTemplates } from "@/lib/analytics/v2/reports/templates";

type SavedReport = {
  id: string;
  name: string;
  config: ReportConfig;
  updated_at: string;
  warnings?: string[];
};

const TABS: { id: ReportListTab; label: string }[] = [
  { id: "all", label: "Alla" },
  { id: "standard", label: "Standardrapporter" },
  { id: "mine", label: "Mina rapporter" },
];

function templateEntries(): ReportListEntry[] {
  return getStandardReportTemplates().map((t) => ({
    kind: "standard",
    id: t.slug,
    name: t.name,
    description: t.description,
    note: t.note,
    config: t.config,
  }));
}

function savedEntries(reports: SavedReport[]): ReportListEntry[] {
  return reports.map((r) => ({
    kind: "saved",
    id: r.id,
    name: r.name,
    config: r.config,
    updatedAt: r.updated_at,
  }));
}

function MetricChips({ metrics }: { metrics: string[] }) {
  const { shown, extra } = metricChipLabels(metrics, 3);
  return (
    <div className="flex flex-wrap gap-1">
      {shown.map((label) => (
        <span
          key={label}
          className="inline-flex whitespace-nowrap rounded-md bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-700 dark:bg-zinc-800 dark:text-zinc-300"
        >
          {label}
        </span>
      ))}
      {extra > 0 ? (
        <span className="inline-flex whitespace-nowrap rounded-md bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-500 dark:bg-zinc-800 dark:text-zinc-400">
          +{extra}
        </span>
      ) : null}
    </div>
  );
}

export default function ReportsListPage() {
  const router = useRouter();
  const [reports, setReports] = useState<SavedReport[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SavedReport | null>(null);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<ReportListTab>("all");
  const [query, setQuery] = useState("");

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await fetch("/api/admin/analytics/v2/reports");
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Kunde inte hämta rapporter");
      setReports(json.reports ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Fel");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const templates = useMemo(() => templateEntries(), []);

  const allEntries = useMemo(
    () => [...templates, ...savedEntries(reports ?? [])],
    [templates, reports],
  );

  const visible = useMemo(
    () => filterReportList(allEntries, tab, query),
    [allEntries, tab, query],
  );
  const { standard: visibleStandard, mine: visibleMine } = useMemo(
    () => partitionReportList(visible),
    [visible],
  );

  const standardCount = templates.length;
  const mineCount = reports?.length ?? 0;
  const tabCounts: Record<ReportListTab, number> = {
    all: standardCount + mineCount,
    standard: standardCount,
    mine: mineCount,
  };

  async function duplicate(report: SavedReport) {
    setBusy(true);
    try {
      const res = await fetch("/api/admin/analytics/v2/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: `${report.name} (kopia)`,
          config: report.config,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Kunde inte duplicera");
      router.push(`/admin/analytics/reports/${json.report.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Fel");
      setBusy(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      const res = await fetch(
        `/api/admin/analytics/v2/reports/${deleteTarget.id}`,
        { method: "DELETE" },
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Kunde inte ta bort");
      setDeleteTarget(null);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Fel");
    } finally {
      setBusy(false);
    }
  }

  const createBtn = (
    <Button asChild size="sm" className={ADMIN_PAGE_PRIMARY_BUTTON_CLASS}>
      <Link href="/admin/analytics/reports/new">
        <Plus className="size-3.5" aria-hidden />
        Skapa rapport
      </Link>
    </Button>
  );

  const showStandard = tab !== "mine";
  const showMine = tab !== "standard";
  const searchActive = query.trim().length > 0;
  const listReady = reports !== null || !!error;
  const noSearchMatches = listReady && visible.length === 0 && searchActive;
  const mineEmpty =
    listReady && !searchActive && showMine && visibleMine.length === 0;

  return (
    <ReportsShell
      title="Rapporter"
      subtitle="Bygg egna rapporter med valfria mått och dimensioner, eller utgå från en standardrapport."
      actions={createBtn}
    >
      {error ? (
        <div className="flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300 sm:flex-row sm:items-center sm:justify-between">
          <p>{error}</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className={ADMIN_REPORTS_OUTLINE_BUTTON_CLASS}
            onClick={() => void load()}
          >
            Försök igen
          </Button>
        </div>
      ) : null}

      {reports === null && !error ? (
        <div className="admin-skel h-40 w-full rounded-xl" aria-hidden />
      ) : (
        <>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div
              className="inline-flex h-9 overflow-hidden rounded-md border border-gray-200 dark:border-[#1F1F23]"
              role="tablist"
              aria-label="Filtrera rapporter"
            >
              {TABS.map((t) => {
                const active = tab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    className={
                      active
                        ? "bg-gray-900 px-3 text-sm text-white dark:bg-white dark:text-gray-900"
                        : "bg-white px-3 text-sm text-gray-700 dark:bg-[#0F0F12] dark:text-gray-300"
                    }
                    onClick={() => setTab(t.id)}
                  >
                    {t.label}{" "}
                    <span
                      className={
                        active
                          ? "ml-1 text-xs tabular-nums text-gray-300 dark:text-gray-500"
                          : "ml-1 text-xs tabular-nums text-gray-400"
                      }
                    >
                      {tabCounts[t.id]}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="relative w-full sm:w-72">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400"
                aria-hidden
              />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Sök rapporter"
                aria-label="Sök rapporter"
                className="h-9 pl-9"
              />
            </div>
          </div>

          {noSearchMatches ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-gray-300 px-6 py-16 text-center dark:border-zinc-700">
              <BarChart3 className="h-14 w-14 text-gray-400" aria-hidden />
              <p className="mt-3 text-sm font-semibold text-gray-900 dark:text-white">
                Inga rapporter matchar sökningen
              </p>
              <p className="mt-1 text-xs text-gray-500 dark:text-zinc-400">
                Prova ett annat ord, eller rensa sökfältet.
              </p>
            </div>
          ) : (
            <ScrollTable minWidth="720px" edgeFade={false} fixed>
              <thead>
                <tr className="border-b border-gray-200 text-xs font-medium text-gray-600 dark:border-[#1F1F23] dark:text-zinc-400">
                  <th className="w-[27%] py-2 pl-4 pr-3 font-medium">Namn</th>
                  <th className="w-[12%] whitespace-nowrap px-3 py-2 font-medium">
                    Dimensioner
                  </th>
                  <th className="w-[18%] px-3 py-2 font-medium">Mått</th>
                  <th className="w-[16%] px-3 py-2 font-medium">Period</th>
                  <th className="w-[14%] whitespace-nowrap px-3 py-2 font-medium">
                    Senast ändrad
                  </th>
                  <th className="w-[88px] px-3 py-2 font-medium">
                    <span className="sr-only">Åtgärd</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {showStandard && visibleStandard.length > 0 ? (
                  <>
                    <tr className="bg-gray-50 dark:bg-zinc-900/70">
                      <td
                        colSpan={6}
                        className="py-2 pl-4 text-xs font-medium uppercase tracking-widest text-zinc-500"
                      >
                        Standardrapporter · {visibleStandard.length}
                      </td>
                    </tr>
                    {visibleStandard.map((entry) => (
                      <ReportRow
                        key={entry.id}
                        entry={entry}
                        busy={busy}
                        onOpen={() =>
                          router.push(
                            `/admin/analytics/reports/new?template=${entry.id}`,
                          )
                        }
                      />
                    ))}
                  </>
                ) : null}

                {showMine ? (
                  <>
                    <tr className="bg-gray-50 dark:bg-zinc-900/70">
                      <td
                        colSpan={6}
                        className="border-t border-gray-100 py-2 pl-4 text-xs font-medium uppercase tracking-widest text-zinc-500 dark:border-[#1F1F23]"
                      >
                        Mina rapporter · {visibleMine.length}
                      </td>
                    </tr>
                    {mineEmpty ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-12">
                          <div className="flex flex-col items-center justify-center text-center">
                            <BarChart3
                              className="h-14 w-14 text-gray-400"
                              aria-hidden
                            />
                            <p className="mt-3 text-sm font-semibold text-gray-900 dark:text-white">
                              Du har inga egna rapporter än
                            </p>
                            <Link
                              href="/admin/analytics/reports/new"
                              className="mt-2 text-sm text-gray-700 underline dark:text-gray-300"
                            >
                              Skapa rapport
                            </Link>
                          </div>
                        </td>
                      </tr>
                    ) : (
                      visibleMine.map((entry) => (
                        <ReportRow
                          key={entry.id}
                          entry={entry}
                          busy={busy}
                          onOpen={() =>
                            router.push(`/admin/analytics/reports/${entry.id}`)
                          }
                          onDuplicate={() => {
                            const src = reports?.find((r) => r.id === entry.id);
                            if (src) void duplicate(src);
                          }}
                          onDelete={() => {
                            const src = reports?.find((r) => r.id === entry.id);
                            if (src) setDeleteTarget(src);
                          }}
                        />
                      ))
                    )}
                  </>
                ) : null}
              </tbody>
            </ScrollTable>
          )}

          <p className="text-xs text-gray-500 dark:text-zinc-400">
            Standardrapporter är mallar: öppna dem, justera och spara som egen
            rapport. De kan inte ändras eller tas bort.
          </p>
        </>
      )}

      <AlertDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <AlertDialogContent className="rounded-xl border-gray-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-gray-900 dark:text-zinc-100">
              Ta bort rapport?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-gray-600 dark:text-zinc-400">
              Rapporten {deleteTarget?.name} tas bort för alltid. Det går inte
              att ångra.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-lg text-xs font-medium">
              Behåll
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => void confirmDelete()}
              className="rounded-lg bg-red-600 text-xs font-medium text-white hover:bg-red-700"
            >
              Ta bort
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </ReportsShell>
  );
}

/** Custom ranges wrap only at the en-dash; each date stays on one line. */
function PeriodLabel({
  config,
}: {
  config: ReportListEntry["config"];
}) {
  const preset = config.datePreset;
  if (
    preset === "last_28" ||
    preset === "last_30" ||
    preset === "since_earliest"
  ) {
    return (
      <span className="whitespace-nowrap">
        {formatDateRangeLabel(config)}
      </span>
    );
  }
  return (
    <>
      <span className="whitespace-nowrap">
        {config.from} –
      </span>{" "}
      <span className="whitespace-nowrap">{config.to}</span>
    </>
  );
}

function ReportRow({
  entry,
  busy,
  onOpen,
  onDuplicate,
  onDelete,
}: {
  entry: ReportListEntry;
  busy: boolean;
  onOpen: () => void;
  onDuplicate?: () => void;
  onDelete?: () => void;
}) {
  const isTemplate = entry.kind === "standard";
  return (
    <tr className="border-b border-gray-100 last:border-0 hover:bg-gray-50 dark:border-[#1F1F23] dark:hover:bg-zinc-900/40">
      <td className="py-3 pl-4 pr-3 align-top">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0">
          <Link
            href={
              isTemplate
                ? `/admin/analytics/reports/new?template=${entry.id}`
                : `/admin/analytics/reports/${entry.id}`
            }
            className="text-sm font-medium text-gray-900 hover:underline dark:text-white"
          >
            {entry.name}
          </Link>
          {isTemplate ? (
            <span className="inline-flex shrink-0 rounded-md bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-700 dark:bg-blue-900/30 dark:text-blue-400">
              Standard
            </span>
          ) : null}
        </div>
        {entry.description ? (
          <p className="mt-0.5 text-xs text-gray-500 dark:text-zinc-400">
            {entry.description}
          </p>
        ) : null}
        {entry.note ? (
          <p className="mt-0.5 text-xs text-gray-500 dark:text-zinc-400">
            {entry.note}
          </p>
        ) : null}
      </td>
      <td className="whitespace-nowrap px-3 py-3 align-top text-sm text-gray-700 dark:text-gray-300">
        {formatDimensionsLabel(entry.config.dimensions ?? [])}
      </td>
      <td className="px-3 py-3 align-top">
        <MetricChips metrics={entry.config.metrics ?? []} />
      </td>
      <td className="px-3 py-3 align-top text-sm text-gray-700 dark:text-gray-300">
        <PeriodLabel config={entry.config} />
      </td>
      <td className="whitespace-nowrap px-3 py-3 align-top text-sm tabular-nums text-gray-700 dark:text-gray-300">
        <span className="text-gray-700 dark:text-gray-300">
          {isTemplate
            ? "Mall"
            : entry.updatedAt
              ? formatStockholmDateTimeClock(entry.updatedAt)
              : "—"}
        </span>
      </td>
      <td className="w-[88px] px-2 py-3 pr-3 text-right align-top">
        {isTemplate ? (
          <Button
            asChild
            variant="outline"
            size="sm"
            className={ADMIN_REPORTS_OUTLINE_BUTTON_CLASS}
          >
            <Link href={`/admin/analytics/reports/new?template=${entry.id}`}>
              Öppna
            </Link>
          </Button>
        ) : (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                aria-label="Åtgärder"
                disabled={busy}
              >
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={onOpen}>Öppna</DropdownMenuItem>
              <DropdownMenuItem onClick={onDuplicate}>
                Duplicera
              </DropdownMenuItem>
              <DropdownMenuItem
                className="text-red-700 focus:text-red-700 dark:text-red-400"
                onClick={onDelete}
              >
                Ta bort
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </td>
    </tr>
  );
}
