"use client";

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
  type ReportColumn,
  type ReportRpcRow,
} from "@/lib/analytics/v2/reports/query";
import type { ReportDimension, ReportMetric } from "@/lib/analytics/v2/reports/config";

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

export function ReportTable({
  columns,
  rows,
  totals,
  dimensions,
  sortKey,
  sortDir,
  onSort,
  truncated,
  totalRows,
}: {
  columns: ReportColumn[];
  rows: ReportRpcRow[];
  totals: Partial<Record<ReportMetric, number | null>>;
  dimensions: ReportDimension[];
  sortKey?: string;
  sortDir?: "asc" | "desc";
  onSort?: (key: string) => void;
  truncated?: boolean;
  totalRows?: number;
}) {
  return (
    <div className="space-y-2">
      {truncated ? (
        <p className="text-xs text-amber-700 dark:text-amber-400">
          Visar 500 av {formatSvNumber(totalRows ?? 500)} rader. Begränsa
          datumintervall eller dimensioner.
        </p>
      ) : null}
      <ScrollTable minWidth="640px">
        <thead>
          <tr className="border-b border-gray-200 text-xs uppercase tracking-wide text-gray-500 dark:border-[#1F1F23]">
            {columns.map((col, i) => {
              const active =
                sortKey === col.key ||
                (col.key === "d1" && sortKey === dimensions[0]);
              return (
                <th
                  key={col.key}
                  className={`${i === 0 ? `${stickyFirstTh} pl-3` : "px-3 py-2"} font-medium ${
                    col.kind === "metric" ? "text-right" : "text-left"
                  }`}
                >
                  {onSort ? (
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 hover:text-gray-900 dark:hover:text-white"
                      onClick={() => onSort(col.key === "d1" ? dimensions[0]! : col.key)}
                    >
                      {col.label}
                      {active ? (sortDir === "asc" ? " ↑" : " ↓") : ""}
                    </button>
                  ) : (
                    col.label
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, idx) => {
            const sessions =
              typeof row.sessions === "number"
                ? row.sessions
                : LOW_N_THRESHOLD;
            const low = sessions < LOW_N_THRESHOLD;
            return (
              <tr
                key={`${row.d1}-${row.d2}-${idx}`}
                className="border-b border-gray-100 last:border-0 dark:border-[#1F1F23]"
              >
                {columns.map((col, i) => {
                  if (col.kind === "dimension") {
                    const dim = dimensions[col.key === "d1" ? 0 : 1]!;
                    const raw = col.key === "d1" ? row.d1 : row.d2;
                    return (
                      <td
                        key={col.key}
                        className={`${i === 0 ? `${stickyFirstTd} pl-3` : "px-3 py-2"} ${lowNNumberClass(low)}`}
                      >
                        {dimensionValueLabel(dim, raw)}
                      </td>
                    );
                  }
                  const v = row[col.key as ReportMetric];
                  return (
                    <td
                      key={col.key}
                      className={`px-3 py-2 text-right tabular-nums ${lowNNumberClass(low)}`}
                    >
                      {formatCell(col, typeof v === "number" ? v : null)}
                    </td>
                  );
                })}
              </tr>
            );
          })}
          <tr className="border-t border-gray-200 bg-gray-50 font-medium dark:border-[#1F1F23] dark:bg-zinc-900/50">
            {columns.map((col, i) => {
              if (col.kind === "dimension") {
                return (
                  <td
                    key={col.key}
                    className={i === 0 ? `${stickyFirstTd} pl-3` : "px-3 py-2"}
                  >
                    {i === 0 ? "Totalt" : ""}
                  </td>
                );
              }
              const v = totals[col.key as ReportMetric];
              return (
                <td
                  key={col.key}
                  className="px-3 py-2 text-right tabular-nums text-gray-900 dark:text-white"
                >
                  {formatCell(col, typeof v === "number" ? v : null)}
                </td>
              );
            })}
          </tr>
        </tbody>
      </ScrollTable>
    </div>
  );
}
