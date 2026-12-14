"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Download, MoreHorizontal, PanelRight } from "lucide-react";
import { ReportConfigBar } from "./report-config-bar";
import { ReportChartView } from "./report-chart";
import { ReportTable, ReportTruncationBanner } from "./report-table";
import { ReportSidePanel } from "./report-side-panel";
import {
  ReportEmptyState,
  ReportQueryError,
  ReportRemovedSelectionsBanner,
} from "./report-states";
import { LowNBanner } from "../v2/low-n-banner";
import { DetailBreadcrumbTitle } from "@/components/admin/detail-breadcrumb-title";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  ADMIN_PAGE_PRIMARY_BUTTON_CLASS,
  ADMIN_REPORTS_OUTLINE_BUTTON_CLASS,
} from "@/lib/admin-form-styles";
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
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { formatStockholmDateTimeClock } from "@/lib/analytics/stockholm-time";
import { formatSvNumber } from "@/lib/analytics/v2/labels";
import { LOW_N_THRESHOLD } from "@/lib/analytics/v2/wilson";
import {
  createDefaultReportConfig,
  type ReportConfig,
} from "@/lib/analytics/v2/reports/config";
import {
  buildReportCsv,
  downloadReportCsv,
  reportCsvFilename,
} from "@/lib/analytics/v2/reports/csv";
import {
  rowSessionsOf,
  type ReportChart,
  type ReportColumn,
  type ReportRpcRow,
  type ReportRpcStatus,
} from "@/lib/analytics/v2/reports/query";
import type { ReportMetric } from "@/lib/analytics/v2/reports/config";
import { areReportDatesReady } from "@/lib/analytics/v2/reports/date-validation";
import {
  ADMIN_REPORT_PANEL_HIDDEN_KEY,
  readLocalStorageFlag,
  writeLocalStorageFlag,
} from "@/lib/admin/panel-visibility";

type QueryResult = {
  columns: ReportColumn[];
  rows: ReportRpcRow[];
  totals: Partial<Record<ReportMetric, number | null>>;
  chart: ReportChart;
  status: ReportRpcStatus;
  warnings: string[];
};

const PANEL_TOGGLE_CLASS =
  "inline-flex h-7 w-7 items-center justify-center rounded-md text-gray-500 hover:bg-gray-100 hover:text-gray-900 dark:hover:bg-zinc-800 dark:hover:text-white";

export function ReportBuilder({
  reportId,
  initialName,
  initialConfig,
  initialWarnings = [],
}: {
  reportId?: string;
  initialName?: string;
  initialConfig?: ReportConfig;
  initialWarnings?: string[];
}) {
  const router = useRouter();
  const [name, setName] = useState(initialName ?? "Ny rapport");
  const [editingName, setEditingName] = useState(false);
  const [config, setConfig] = useState<ReportConfig>(
    () => initialConfig ?? createDefaultReportConfig(),
  );
  const [savedSnapshot, setSavedSnapshot] = useState(() =>
    JSON.stringify({
      name: initialName ?? "Ny rapport",
      config: initialConfig ?? createDefaultReportConfig(),
    }),
  );
  const [result, setResult] = useState<QueryResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadWarnings, setLoadWarnings] = useState<string[]>(initialWarnings);
  const [warningsDismissed, setWarningsDismissed] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dataPanelOpen, setDataPanelOpen] = useState(false);
  const [datesReady, setDatesReady] = useState(true);
  const [panelHidden, setPanelHidden] = useState(false);
  const [panelReady, setPanelReady] = useState(false);
  const [mobilePanelOpen, setMobilePanelOpen] = useState(false);
  const descriptionRef = useRef<HTMLTextAreaElement | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reqId = useRef(0);

  useEffect(() => {
    setPanelHidden(readLocalStorageFlag(ADMIN_REPORT_PANEL_HIDDEN_KEY));
    setPanelReady(true);
  }, []);

  useEffect(() => {
    const el = descriptionRef.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = `${Math.max(el.scrollHeight, 20)}px`;
  }, [config.description]);

  function setPanelHiddenPersist(hidden: boolean) {
    setPanelHidden(hidden);
    writeLocalStorageFlag(ADMIN_REPORT_PANEL_HIDDEN_KEY, hidden);
  }

  const dirty = useMemo(
    () => JSON.stringify({ name, config }) !== savedSnapshot,
    [name, config, savedSnapshot],
  );

  const runQuery = useCallback(async (cfg: ReportConfig) => {
    if (!areReportDatesReady(cfg.from, cfg.to)) return;
    const id = ++reqId.current;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/analytics/v2/reports/query", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ config: cfg }),
      });
      const json = await res.json();
      if (id !== reqId.current) return;
      if (!res.ok) throw new Error(json.error || "Kunde inte köra rapporten");
      setResult({
        columns: json.columns,
        rows: json.rows,
        totals: json.totals,
        chart: json.chart,
        status: json.status,
        warnings: json.warnings ?? [],
      });
    } catch (e) {
      if (id !== reqId.current) return;
      setError(e instanceof Error ? e.message : "Fel");
      setResult(null);
    } finally {
      if (id === reqId.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!datesReady) return;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      void runQuery(config);
    }, 300);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [config, runQuery, datesReady]);

  function onConfigChange(next: ReportConfig) {
    setConfig(next);
  }

  function onSort(key: string) {
    setConfig((prev) => {
      const same = prev.sortKey === key;
      return {
        ...prev,
        sortKey: key,
        sortDir:
          same && prev.sortDir === "desc"
            ? "asc"
            : same && prev.sortDir === "asc"
              ? "desc"
              : key === prev.dimensions[0]
                ? "asc"
                : "desc",
      };
    });
  }

  async function save(asNew: boolean) {
    setSaving(true);
    setError(null);
    try {
      if (!asNew && reportId) {
        const res = await fetch(`/api/admin/analytics/v2/reports/${reportId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name, config }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Kunde inte spara");
        setSavedSnapshot(JSON.stringify({ name, config }));
        setLoadWarnings(json.warnings ?? []);
        setWarningsDismissed(true);
      } else {
        const res = await fetch("/api/admin/analytics/v2/reports", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name, config }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Kunde inte spara");
        setSavedSnapshot(JSON.stringify({ name, config }));
        setWarningsDismissed(true);
        router.replace(`/admin/analytics/reports/${json.report.id}`);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Fel");
    } finally {
      setSaving(false);
    }
  }

  async function duplicate() {
    setSaving(true);
    try {
      const res = await fetch("/api/admin/analytics/v2/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: `${name} (kopia)`, config }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Kunde inte duplicera");
      router.push(`/admin/analytics/reports/${json.report.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Fel");
      setSaving(false);
    }
  }

  async function remove() {
    if (!reportId) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/analytics/v2/reports/${reportId}`, {
        method: "DELETE",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Kunde inte ta bort");
      router.push("/admin/analytics/reports");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Fel");
      setSaving(false);
    }
  }

  function exportCsv() {
    if (!result) return;
    const csv = buildReportCsv({
      columns: result.columns,
      rows: result.rows,
      totals: result.totals,
      dimensions: config.dimensions,
    });
    downloadReportCsv(reportCsvFilename(name), csv);
  }

  const lowN = (result?.rows ?? []).some(
    (r) => rowSessionsOf(r) < LOW_N_THRESHOLD && rowSessionsOf(r) > 0,
  );

  const status = result?.status;
  const showLoadWarnings =
    loadWarnings.length > 0 && !warningsDismissed;
  const twoDims = config.dimensions.length > 1;
  // Spec: note when not all selected metrics are drawn (e.g. future chart limits).
  const showExtraNote =
    !twoDims &&
    !!result &&
    config.metrics.length > result.chart.series.length;

  const headerActions = (
    <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:justify-end">
      {dirty ? (
        <span className="inline-flex rounded-md bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-700 dark:bg-amber-900/30 dark:text-amber-400">
          Osparade ändringar
        </span>
      ) : null}
      <Button
        variant="outline"
        size="sm"
        className={`${ADMIN_REPORTS_OUTLINE_BUTTON_CLASS} hidden sm:inline-flex`}
        onClick={exportCsv}
        disabled={!result}
      >
        <Download className="size-3.5" strokeWidth={2} aria-hidden />
        Exportera CSV
      </Button>
      <Button
        variant="outline"
        size="sm"
        className={`${ADMIN_REPORTS_OUTLINE_BUTTON_CLASS} hidden sm:inline-flex`}
        onClick={() => void save(true)}
        disabled={saving}
      >
        Spara som ny
      </Button>
      <Button
        size="sm"
        className={`${ADMIN_PAGE_PRIMARY_BUTTON_CLASS} disabled:bg-gray-900 disabled:opacity-50 disabled:text-white dark:disabled:bg-zinc-50 dark:disabled:text-zinc-900`}
        onClick={() => void save(false)}
        disabled={saving || (!dirty && !!reportId)}
      >
        Spara
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="outline"
            size="sm"
            className={`${ADMIN_REPORTS_OUTLINE_BUTTON_CLASS} !w-8 !px-0`}
            aria-label="Fler åtgärder"
          >
            <MoreHorizontal className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem
            className="sm:hidden"
            disabled={!result}
            onClick={exportCsv}
          >
            Exportera CSV
          </DropdownMenuItem>
          <DropdownMenuItem
            className="sm:hidden"
            disabled={saving}
            onClick={() => void save(true)}
          >
            Spara som ny
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={!reportId || saving}
            onClick={() => void duplicate()}
          >
            Duplicera
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={!reportId}
            className="text-red-700 focus:text-red-700 dark:text-red-400"
            onClick={() => setDeleteOpen(true)}
          >
            Ta bort
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {panelReady && panelHidden ? (
        <button
          type="button"
          className={`${PANEL_TOGGLE_CLASS} hidden lg:inline-flex`}
          aria-label="Visa inställningar"
          title="Visa inställningar"
          onClick={() => setPanelHiddenPersist(false)}
        >
          <PanelRight className="h-4 w-4" aria-hidden />
        </button>
      ) : null}
      <button
        type="button"
        className={`${PANEL_TOGGLE_CLASS} lg:hidden`}
        aria-label="Visa inställningar"
        title="Visa inställningar"
        onClick={() => setMobilePanelOpen(true)}
      >
        <PanelRight className="h-4 w-4" aria-hidden />
      </button>
    </div>
  );

  const mainContent = (
    <div className="min-w-0 flex-1 space-y-5 px-6 py-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
        <div className="min-w-0 w-full flex-1 space-y-1">
          <Link
            href="/admin/analytics/reports"
            className="inline-flex items-center gap-1 text-xs text-gray-500 hover:text-gray-900 dark:text-zinc-400 dark:hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
            Rapporter
          </Link>
          {editingName ? (
            <Input
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value.slice(0, 120))}
              onBlur={() => setEditingName(false)}
              onKeyDown={(e) => {
                if (e.key === "Enter") setEditingName(false);
              }}
              className="admin-form-fields w-full text-2xl font-bold"
              aria-label="Rapportnamn"
            />
          ) : (
            <h1
              className="w-full cursor-text text-2xl font-bold text-gray-900 dark:text-white"
              onClick={() => setEditingName(true)}
              title="Klicka för att redigera namnet"
            >
              {name}
            </h1>
          )}
          <Textarea
            ref={descriptionRef}
            value={config.description ?? ""}
            onChange={(e) =>
              onConfigChange({
                ...config,
                description: e.target.value.slice(0, 500) || undefined,
              })
            }
            placeholder="Beskrivning (valfritt)"
            rows={1}
            className="mt-1 !min-h-0 w-full !resize-none overflow-hidden whitespace-pre-wrap break-words rounded-none border-0 border-b border-transparent bg-transparent px-0 py-0 text-sm leading-5 text-gray-500 shadow-none focus-visible:border-gray-300 focus-visible:ring-0 focus-visible:ring-offset-0 dark:text-zinc-400 dark:focus-visible:border-zinc-600"
            aria-label="Rapportbeskrivning"
          />
        </div>
        {headerActions}
      </div>

      <ReportConfigBar
        config={config}
        onChange={onConfigChange}
        onDatesReadyChange={setDatesReady}
        dataPanelOpen={dataPanelOpen}
        onDataPanelOpenChange={setDataPanelOpen}
      />

      {showLoadWarnings ? (
        <ReportRemovedSelectionsBanner
          warnings={loadWarnings}
          saving={saving}
          onSave={() => void save(false)}
          onDismiss={() => setWarningsDismissed(true)}
        />
      ) : null}

      {error ? (
        <ReportQueryError
          message={error}
          onRetry={() => void runQuery(config)}
        />
      ) : null}

      {!error && loading && !result ? (
        <div className="admin-skel h-80 w-full rounded-xl" aria-hidden />
      ) : null}

      {!error && result && result.rows.length === 0 ? (
        <ReportEmptyState />
      ) : null}

      {!error && result && result.rows.length > 0 ? (
        <>
          <div className="relative">
            {loading ? (
              <div className="absolute inset-0 z-10 rounded-xl bg-white/40 dark:bg-black/20" />
            ) : null}
            <ReportChartView
              chart={result.chart}
              captionMode={twoDims ? "first" : "all"}
              extraMetricsInTable={showExtraNote}
              chartType={
                result.chart.type === "bar_horizontal"
                  ? "bar_horizontal"
                  : config.chartType === "bar"
                    ? "bar"
                    : "line"
              }
              showLineBarToggle={result.chart.type !== "bar_horizontal"}
              onChartTypeChange={(t) =>
                onConfigChange({ ...config, chartType: t })
              }
              truncationBanner={
                <ReportTruncationBanner
                  truncated={status?.truncated}
                  totalRows={status?.total_rows}
                />
              }
            />
          </div>

          <LowNBanner show={lowN} entity="rad" />

          <ReportTable
            columns={result.columns}
            rows={result.rows}
            totals={result.totals}
            dimensions={config.dimensions}
            from={config.from}
            to={config.to}
            sortKey={config.sortKey}
            sortDir={config.sortDir}
            onSort={onSort}
            truncated={status?.truncated}
            totalRows={status?.total_rows}
          />

          <div className="space-y-1 rounded-md bg-gray-100 px-3 py-2 text-xs text-gray-600 dark:bg-zinc-900 dark:text-gray-400">
            <p>
              Bottfilter på ·{" "}
              {formatSvNumber(status?.clean_after_filters ?? 0)} rena besök
              efter filter
              {status &&
              status.clean_before_filters !== status.clean_after_filters
                ? ` av ${formatSvNumber(status.clean_before_filters)} före filter`
                : ""}
              {(status?.unlinked_purchases ?? 0) > 0
                ? ` · ${formatSvNumber(status!.unlinked_purchases)} köp ej kopplade`
                : ""}
              {status?.refreshed_at
                ? ` · Uppdaterad ${formatStockholmDateTimeClock(status.refreshed_at)}`
                : " · Ej uppdaterad ännu"}
            </p>
            <p>
              Rena besök = efter bot-/förhandsladdningsfilter. Köp = slutförd
              reservation (inte testköp), kopplad via session.
            </p>
          </div>
        </>
      ) : null}
    </div>
  );

  return (
    <>
      <DetailBreadcrumbTitle title={name || "Ny rapport"} />
      <div className="flex w-full min-h-[calc(100dvh-4rem)] items-stretch">
        {mainContent}
        {panelReady && !panelHidden ? (
          <div className="relative hidden w-[320px] shrink-0 lg:block">
            <ReportSidePanel
              config={config}
              onChange={onConfigChange}
              onOpenDataPanel={() => setDataPanelOpen(true)}
              onHide={() => setPanelHiddenPersist(true)}
              name={name}
              onNameChange={setName}
            />
          </div>
        ) : null}
      </div>

      <Sheet open={mobilePanelOpen} onOpenChange={setMobilePanelOpen}>
        <SheetContent
          side="bottom"
          className="max-h-[85vh] overflow-y-auto bg-white p-0 dark:bg-[#0F0F12]"
        >
          <SheetHeader className="sr-only">
            <SheetTitle>Rapportinställningar</SheetTitle>
          </SheetHeader>
          <div className="mx-auto w-full max-w-lg">
            <ReportSidePanel
              config={config}
              onChange={onConfigChange}
              onOpenDataPanel={() => {
                setMobilePanelOpen(false);
                setDataPanelOpen(true);
              }}
              onHide={() => setMobilePanelOpen(false)}
              name={name}
              onNameChange={setName}
            />
          </div>
        </SheetContent>
      </Sheet>

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent className="rounded-xl border-gray-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-gray-900 dark:text-zinc-100">
              Ta bort rapport?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-gray-600 dark:text-zinc-400">
              Rapporten {name} tas bort för alltid. Det går inte att ångra.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-lg text-xs font-medium">
              Behåll
            </AlertDialogCancel>
            <AlertDialogAction
              className="rounded-lg bg-red-600 text-xs font-medium text-white hover:bg-red-700"
              onClick={() => void remove()}
            >
              Ta bort
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
