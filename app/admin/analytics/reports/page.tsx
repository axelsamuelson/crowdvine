"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MoreHorizontal } from "lucide-react";
import { ReportsShell } from "./reports-shell";
import { ScrollTable, stickyFirstTd, stickyFirstTh } from "../v2/scroll-table";
import { Button } from "@/components/ui/button";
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
import {
  formatDateRangeLabel,
  formatDimensionsLabel,
  formatMetricsSummary,
  type ReportConfig,
} from "@/lib/analytics/v2/reports/config";

type SavedReport = {
  id: string;
  name: string;
  config: ReportConfig;
  updated_at: string;
  warnings?: string[];
};

export default function ReportsListPage() {
  const router = useRouter();
  const [reports, setReports] = useState<SavedReport[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SavedReport | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await fetch("/api/admin/analytics/v2/reports");
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Kunde inte hämta rapporter");
      setReports(json.reports ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Fel");
      setReports([]);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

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
    <Button asChild>
      <Link href="/admin/analytics/reports/new">Skapa rapport</Link>
    </Button>
  );

  return (
    <ReportsShell
      title="Rapporter"
      subtitle="Bygg egna rapporter med valfria metrics och dimensioner."
      actions={reports && reports.length > 0 ? createBtn : undefined}
    >
      {error ? (
        <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">
          {error}
        </p>
      ) : null}

      {reports === null ? (
        <div className="admin-skel h-40 w-full rounded-xl" aria-hidden />
      ) : reports.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-gray-300 px-6 py-16 text-center dark:border-zinc-700">
          <p className="text-sm text-gray-600 dark:text-gray-400">
            Du har inga sparade rapporter än.
          </p>
          <div className="mt-4">{createBtn}</div>
        </div>
      ) : (
        <ScrollTable minWidth="720px">
          <thead>
            <tr className="border-b border-gray-200 text-xs uppercase tracking-wide text-gray-500 dark:border-[#1F1F23]">
              <th className={`${stickyFirstTh} pl-3 font-medium`}>Namn</th>
              <th className="px-3 py-2 font-medium">Dimensioner</th>
              <th className="px-3 py-2 font-medium">Metrics</th>
              <th className="px-3 py-2 font-medium">Datumintervall</th>
              <th className="px-3 py-2 font-medium">Senast uppdaterad</th>
              <th className="px-3 py-2 font-medium">Åtgärder</th>
            </tr>
          </thead>
          <tbody>
            {reports.map((r) => (
              <tr
                key={r.id}
                className="border-b border-gray-100 last:border-0 dark:border-[#1F1F23]"
              >
                <td className={`${stickyFirstTd} pl-3`}>
                  <Link
                    href={`/admin/analytics/reports/${r.id}`}
                    className="font-medium text-gray-900 hover:underline dark:text-white"
                  >
                    {r.name}
                  </Link>
                </td>
                <td className="px-3 py-2 text-gray-700 dark:text-gray-300">
                  {formatDimensionsLabel(r.config.dimensions ?? [])}
                </td>
                <td className="px-3 py-2 text-gray-700 dark:text-gray-300">
                  {formatMetricsSummary(r.config.metrics ?? [])}
                </td>
                <td className="px-3 py-2 text-gray-700 dark:text-gray-300">
                  {formatDateRangeLabel(r.config)}
                </td>
                <td className="px-3 py-2 tabular-nums text-gray-600 dark:text-gray-400">
                  {formatStockholmDateTimeClock(r.updated_at)}
                </td>
                <td className="px-3 py-2">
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
                      <DropdownMenuItem
                        onClick={() =>
                          router.push(`/admin/analytics/reports/${r.id}`)
                        }
                      >
                        Öppna
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => void duplicate(r)}>
                        Duplicera
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        className="text-red-600"
                        onClick={() => setDeleteTarget(r)}
                      >
                        Ta bort
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </td>
              </tr>
            ))}
          </tbody>
        </ScrollTable>
      )}

      <AlertDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Ta bort rapport?</AlertDialogTitle>
            <AlertDialogDescription>
              Ta bort rapporten {deleteTarget?.name}? Det går inte att ångra.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Avbryt</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => void confirmDelete()}
              className="bg-red-600 hover:bg-red-700"
            >
              Ta bort
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </ReportsShell>
  );
}
