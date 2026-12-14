"use client";

import { ArrowDown, ArrowUp, Info } from "lucide-react";
import {
  formatSvNumber,
  formatSvPercent,
  formatSvSek,
} from "@/lib/analytics/v2/labels";
import { LOW_N_THRESHOLD } from "@/lib/analytics/v2/wilson";
import { lowNNumberClass } from "../v2/low-n-banner";
import { ScrollTable, stickyFirstTd, stickyFirstTh } from "../v2/scroll-table";
import {
  dimensionValueLabel,
  isNonAdditiveMetric,
  rowSessionsOf,
  type ReportColumn,
  type ReportRpcRow,
} from "@/lib/analytics/v2/reports/query";
import type {
  ReportDimension,
  ReportMetric,
} from "@/lib/analytics/v2/reports/config";
import {
  isLowVolumeRow,
  partialPeriodLabel,
} from "@/lib/analytics/v2/reports/partial-period";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

function formatCell(
  col: ReportColumn,
  value: number | null | undefined,
): string {
  if (value == null || Number.isNaN(value)) return "—";
  if (col.format === "percent") return formatSvPercent(value);
  if (col.format === "sek") return formatSvSek(value);
  if (col.format === "duration") return `${formatSvNumber(Math.round(value))} s`;
  return formatSvNumber(value);
}

function TruncationBanner({
  truncated,
  totalRows,
}: {
  truncated?: boolean;
  totalRows?: number;
}) {
  if (!truncated) return null;
  return (
    <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
      Visar 500 av {formatSvNumber(totalRows ?? 500)} rader. Begränsa
      datumintervall eller dimensioner.
    </p>
  );
}

export function ReportTruncationBanner({
  truncated,
  totalRows,
}: {
  truncated?: boolean;
  totalRows?: number;
}) {
  return <TruncationBanner truncated={truncated} totalRows={totalRows} />;
}

export function ReportTable({
  columns,
  rows,
  totals,
  dimensions,
  from,
  to,
  sortKey,
  sortDir,
  onSort,
  truncated,
  totalRows,
  showTotals = true,
}: {
  columns: ReportColumn[];
  rows: ReportRpcRow[];
  totals: Partial<Record<ReportMetric, number | null>>;
  dimensions: ReportDimension[];
  from: string;
  to: string;
  sortKey?: string;
  sortDir?: "asc" | "desc";
  onSort?: (key: string) => void;
  truncated?: boolean;
  totalRows?: number;
  showTotals?: boolean;
}) {
  const nonAdditiveInView = columns.filter(
    (c) => c.metric && isNonAdditiveMetric(c.metric),
  );

  return (
    <div className="space-y-2">
      <TruncationBanner truncated={truncated} totalRows={totalRows} />
      <ScrollTable minWidth="640px" edgeFade={false}>
        <thead>
          <tr className="border-b border-gray-200 dark:border-[#1F1F23]">
            {columns.map((col, i) => {
              const active =
                sortKey === col.key ||
                (col.key === "d1" && sortKey === dimensions[0]) ||
                (col.metric != null && sortKey === col.metric);
              const starred =
                col.metric != null && isNonAdditiveMetric(col.metric);
              const isLast = i === columns.length - 1;
              const pad =
                i === 0
                  ? `${stickyFirstTh} pl-4`
                  : isLast
                    ? "py-2 pl-3 pr-4"
                    : "px-3 py-2";
              return (
                <th
                  key={col.key}
                  className={`${pad} text-xs font-medium text-gray-600 dark:text-zinc-400 ${
                    col.kind === "metric" ? "text-right" : "text-left"
                  }`}
                >
                  {onSort ? (
                    <button
                      type="button"
                      className={`inline-flex items-center gap-1 ${
                        active
                          ? "text-gray-900 dark:text-white"
                          : "hover:text-gray-900 dark:hover:text-white"
                      }`}
                      onClick={() =>
                        onSort(
                          col.key === "d1"
                            ? dimensions[0]!
                            : col.key === "d2"
                              ? dimensions[1]!
                              : col.key,
                        )
                      }
                    >
                      {col.label}
                      {starred ? " *" : ""}
                      {active ? (
                        sortDir === "asc" ? (
                          <ArrowUp className="h-3 w-3" aria-hidden />
                        ) : (
                          <ArrowDown className="h-3 w-3" aria-hidden />
                        )
                      ) : null}
                    </button>
                  ) : (
                    <>
                      {col.label}
                      {starred ? " *" : ""}
                    </>
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {showTotals ? (
            <tr className="border-b border-gray-200 bg-gray-50 font-medium text-gray-900 dark:border-[#1F1F23] dark:bg-zinc-900/50 dark:text-white">
              {columns.map((col, i) => {
                const isLast = i === columns.length - 1;
                if (col.kind === "dimension") {
                  return (
                    <td
                      key={col.key}
                      className={
                        i === 0
                          ? "sticky left-0 z-10 bg-gray-50 py-2 pl-4 pr-3 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.12)] dark:bg-zinc-900/50"
                          : isLast
                            ? "bg-gray-50 py-2 pl-3 pr-4 dark:bg-zinc-900/50"
                            : "bg-gray-50 px-3 py-2 dark:bg-zinc-900/50"
                      }
                    >
                      {i === 0 ? (
                        <>
                          <span className="inline-flex items-center gap-1.5">
                            Hela urvalet
                            <TooltipProvider>
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Info
                                    className="h-3.5 w-3.5 text-gray-400"
                                    aria-label="Om hela urvalet"
                                  />
                                </TooltipTrigger>
                                <TooltipContent className="max-w-xs text-xs">
                                  Beräknad separat för hela urvalet, inte en
                                  summa av raderna.
                                </TooltipContent>
                              </Tooltip>
                            </TooltipProvider>
                          </span>
                          <span className="block text-[11px] font-normal text-gray-500 dark:text-zinc-400">
                            beräknad separat, inte radsumma
                          </span>
                        </>
                      ) : null}
                    </td>
                  );
                }
                const v = totals[col.key as ReportMetric];
                return (
                  <td
                    key={col.key}
                    className={`${
                      isLast ? "py-2 pl-3 pr-4" : "px-3 py-2"
                    } bg-gray-50 text-right tabular-nums dark:bg-zinc-900/50`}
                  >
                    {formatCell(col, typeof v === "number" ? v : null)}
                  </td>
                );
              })}
            </tr>
          ) : null}

          {rows.map((row, idx) => {
            const sessions = rowSessionsOf(row);
            const low = sessions < LOW_N_THRESHOLD;
            const lowHint = isLowVolumeRow(sessions);
            return (
              <tr
                key={`${row.d1}-${row.d2}-${idx}`}
                className={`border-b border-gray-100 last:border-0 dark:border-[#1F1F23] ${
                  low ? "text-gray-400 dark:text-zinc-500" : "text-gray-800 dark:text-zinc-200"
                }`}
              >
                {columns.map((col, i) => {
                  const isLast = i === columns.length - 1;
                  if (col.kind === "dimension") {
                    const dimIdx = col.key === "d1" ? 0 : 1;
                    const dim = dimensions[dimIdx]!;
                    const raw = col.key === "d1" ? row.d1 : row.d2;
                    const partial =
                      dimIdx === 0
                        ? partialPeriodLabel(dim, raw, from, to)
                        : null;
                    const dimPad =
                      i === 0
                        ? `${stickyFirstTd} pl-4`
                        : isLast
                          ? "py-2 pl-3 pr-4"
                          : "px-3 py-2";
                    return (
                      <td
                        key={col.key}
                        className={`${dimPad} whitespace-nowrap tabular-nums ${lowNNumberClass(low)}`}
                      >
                        {dimensionValueLabel(dim, raw)}
                        {partial ? (
                          <span className="ml-1 rounded bg-gray-100 px-1.5 py-0.5 text-[11px] font-medium text-gray-600 dark:bg-zinc-800 dark:text-zinc-300">
                            {partial}
                          </span>
                        ) : null}
                        {i === 0 && lowHint ? (
                          <span className="ml-1 text-[11px] text-gray-400 dark:text-zinc-500">
                            · &lt;30 besök
                          </span>
                        ) : null}
                      </td>
                    );
                  }
                  const v = row[col.key as ReportMetric];
                  return (
                    <td
                      key={col.key}
                      className={`${
                        isLast ? "py-2 pl-3 pr-4" : "px-3 py-2"
                      } text-right tabular-nums ${lowNNumberClass(low)}`}
                    >
                      {formatCell(col, typeof v === "number" ? v : null)}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </ScrollTable>

      {nonAdditiveInView.length > 0 ? (
        <p className="text-xs text-gray-500 dark:text-zinc-400">
          * Mått märkta * räknas om för hela urvalet och är inte en summa eller
          ett snitt av raderna.
        </p>
      ) : null}
    </div>
  );
}
