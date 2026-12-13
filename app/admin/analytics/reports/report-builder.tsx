"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { MoreHorizontal } from "lucide-react";
import { ReportsShell } from "./reports-shell";
import { ReportConfigBar } from "./report-config-bar";
import { ReportChartView } from "./report-chart";
import { ReportTable } from "./report-table";
import { LowNBanner } from "../v2/low-n-banner";
import { HowWeCountButton } from "../v2/how-we-count-panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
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

type QueryResult = {
  columns: ReportColumn[];
  rows: ReportRpcRow[];
  totals: Partial<Record<ReportMetric, number | null>>;
  chart: ReportChart;
  status: ReportRpcStatus;
  warnings: string[];
};

export function ReportBuilder({
  reportId,
  initialName,
  initialConfig,
}: {
  reportId?: string;
  initialName?: string;
  initialConfig?: ReportConfig;
}) {
  const router = useRouter();
  const [name, setName] = useState(initialName ?? "Ny rapport");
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
  const [warnings, setWarnings] = useState<string[]>([]);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reqId = useRef(0);

  const dirty = useMemo(
    () => JSON.stringify({ name, config }) !== savedSnapshot,
    [name, config, savedSnapshot],
  );

  const runQuery = useCallback(async (cfg: ReportConfig) => {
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
      setWarnings(json.warnings ?? []);
    } catch (e) {
      if (id !== reqId.current) return;
      setError(e instanceof Error ? e.message : "Fel");
    } finally {
      if (id === reqId.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      void runQuery(config);
    }, 300);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [config, runQuery]);

  function onConfigChange(next: ReportConfig) {
    setConfig(next);
  }

  function onSort(key: string) {
    setConfig((prev) => {
      const same = prev.sortKey === key;
      return {
        ...prev,
        sortKey: key,
        sortDir: same && prev.sortDir === "desc" ? "asc" : same && prev.sortDir === "asc" ? "desc" : (key === prev.dimensions[0] ? "asc" : "desc"),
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
        setWarnings(json.warnings ?? []);
      } else {
        const res = await fetch("/api/admin/analytics/v2/reports", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name, config }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Kunde inte spara");
        setSavedSnapshot(JSON.stringify({ name, config }));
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

  return (
    <ReportsShell hideHeader>
      <div className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Input
                value={name}
                onChange={(e) => setName(e.target.value.slice(0, 120))}
                className="max-w-md text-lg font-semibold"
                aria-label="Rapportnamn"
              />
              {dirty ? (
                <Badge
                  variant="outline"
                  className="border-amber-300 text-amber-700 dark:border-amber-800 dark:text-amber-400"
                >
                  Osparade ändringar
                </Badge>
              ) : null}
              <HowWeCountButton />
            </div>
            <Input
              value={config.description ?? ""}
              onChange={(e) =>
                onConfigChange({
                  ...config,
                  description: e.target.value.slice(0, 500) || undefined,
                })
              }
              placeholder="Beskrivning (valfritt)"
              className="max-w-xl border-0 bg-transparent px-0 text-sm text-gray-500 shadow-none focus-visible:ring-0 dark:text-zinc-400"
              aria-label="Rapportbeskrivning"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              className={ADMIN_PAGE_PRIMARY_BUTTON_CLASS}
              onClick={() => void save(false)}
              disabled={saving || (!dirty && !!reportId)}
            >
              Spara
            </Button>
            <Button
              variant="outline"
              size="sm"
              className={ADMIN_REPORTS_OUTLINE_BUTTON_CLASS}
              onClick={() => void save(true)}
              disabled={saving}
            >
              Spara som ny
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-gray-600 hover:bg-gray-100 hover:text-gray-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white"
                  aria-label="Fler åtgärder"
                >
                  <MoreHorizontal className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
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
            <Button
              variant="outline"
              size="sm"
              className={ADMIN_REPORTS_OUTLINE_BUTTON_CLASS}
              onClick={exportCsv}
              disabled={!result}
            >
              Exportera CSV
            </Button>
          </div>
        </div>

        <ReportConfigBar config={config} onChange={onConfigChange} />

        {warnings.length > 0 ? (
          <p className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
            {warnings.join(" · ")}
          </p>
        ) : null}
        {error ? (
          <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">
            {error}
          </p>
        ) : null}

        {loading && !result ? (
          <div className="admin-skel h-80 w-full rounded-xl" aria-hidden />
        ) : result ? (
          <>
            <div className="relative">
              {loading ? (
                <div className="absolute inset-0 z-10 rounded-xl bg-white/40 dark:bg-black/20" />
              ) : null}
              <ReportChartView chart={result.chart} />
            </div>

            <LowNBanner show={lowN} entity="rad" />

            <ReportTable
              columns={result.columns}
              rows={result.rows}
              totals={result.totals}
              dimensions={config.dimensions}
              sortKey={config.sortKey}
              sortDir={config.sortDir}
              onSort={onSort}
              truncated={status?.truncated}
              totalRows={status?.total_rows}
            />

            <div className="space-y-1 rounded-md bg-gray-100 px-3 py-2 text-xs text-gray-600 dark:bg-zinc-900 dark:text-gray-400">
              <p>
                Bottfilter på · {formatSvNumber(status?.clean_after_filters ?? 0)}{" "}
                rena besök av {formatSvNumber(status?.clean_before_filters ?? 0)}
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
    </ReportsShell>
  );
}
