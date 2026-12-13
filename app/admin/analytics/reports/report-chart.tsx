"use client";

import type { ReactNode } from "react";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Scatter,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  formatSvNumber,
  formatSvPercent,
  formatSvSek,
} from "@/lib/analytics/v2/labels";
import type {
  ReportChart,
  ReportChartSeries,
} from "@/lib/analytics/v2/reports/query";
import type { ReportChartType } from "@/lib/analytics/v2/reports/config";

/** Admin semantic palette — no pink/purple. */
const COLORS = [
  "#111827", // gray-900
  "#2563eb", // blue-600
  "#059669", // emerald-600
  "#d97706", // amber-600
  "#9ca3af", // gray-400
];

const TIP =
  "max-w-xs rounded-lg border border-gray-200 bg-white p-3 text-sm tabular-nums text-gray-900 shadow-lg dark:border-zinc-700 dark:bg-[#1F1F23] dark:text-white";

function formatY(
  value: number | null | undefined,
  yFormat: ReportChart["yFormat"],
) {
  if (value == null || Number.isNaN(value)) return "—";
  if (yFormat === "percent") return formatSvPercent(value);
  if (yFormat === "sek") return formatSvSek(value);
  if (yFormat === "duration") return `${formatSvNumber(Math.round(value))} s`;
  return formatSvNumber(value);
}

function seriesFormat(
  series: ReportChartSeries,
  chart: ReportChart,
): ReportChart["yFormat"] {
  return series.format ?? chart.yFormat;
}

function axisHint(
  series: ReportChartSeries,
  chart: ReportChart,
  isHorizontal: boolean,
): string | null {
  if (!chart.dualAxis) return null;
  const onRight = series.yAxisId === "right";
  if (isHorizontal) {
    return onRight ? "(övre axel)" : "(nedre axel)";
  }
  return onRight ? "(höger axel)" : "(vänster axel)";
}

export function ReportChartView({
  chart,
  captionMode = "all",
  extraMetricsInTable = false,
  chartType,
  onChartTypeChange,
  showLineBarToggle,
  truncationBanner,
}: {
  chart: ReportChart;
  /** "all" = "Grafen visar:"; "first" = "Grafen visar första måttet:" */
  captionMode?: "all" | "first";
  /** Append "· övriga valda mått visas i tabellen" */
  extraMetricsInTable?: boolean;
  chartType?: ReportChartType;
  onChartTypeChange?: (t: "line" | "bar") => void;
  showLineBarToggle?: boolean;
  truncationBanner?: ReactNode;
}) {
  const isHorizontalBar = chart.type === "bar_horizontal";
  const dual = !!chart.dualAxis;
  const activeType = chartType ?? chart.type;
  const useLine = activeType === "line" && !isHorizontalBar;

  return (
    <div className="space-y-2">
      {truncationBanner}
      <div className="rounded-xl border border-gray-200 bg-white p-4 dark:border-[#1F1F23] dark:bg-[#0F0F12]">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-wrap items-center gap-3 text-sm">
            <span className="text-xs font-medium text-gray-500 dark:text-zinc-400">
              {captionMode === "first"
                ? "Grafen visar första måttet:"
                : "Grafen visar:"}
            </span>
            {chart.series.map((s, i) => {
              const hint = axisHint(s, chart, isHorizontalBar);
              return (
                <span
                  key={s.key}
                  className="inline-flex items-center gap-1.5 text-gray-900 dark:text-zinc-100"
                >
                  <span
                    className="h-0.5 w-4 shrink-0 rounded-sm"
                    style={{ backgroundColor: COLORS[i % COLORS.length] }}
                    aria-hidden
                  />
                  {s.label}
                  {hint ? (
                    <span className="text-xs text-gray-500 dark:text-zinc-400">
                      {hint}
                    </span>
                  ) : null}
                </span>
              );
            })}
            {extraMetricsInTable ? (
              <span className="text-xs text-gray-400 dark:text-zinc-500">
                · övriga valda mått visas i tabellen
              </span>
            ) : null}
          </div>
          {showLineBarToggle && onChartTypeChange && !isHorizontalBar ? (
            <div className="inline-flex h-8 overflow-hidden rounded-md border border-gray-200 text-xs dark:border-[#1F1F23]">
              <button
                type="button"
                className={
                  useLine
                    ? "bg-gray-900 px-3 leading-8 text-white dark:bg-white dark:text-gray-900"
                    : "px-3 leading-8 text-gray-700 dark:text-zinc-300"
                }
                onClick={() => onChartTypeChange("line")}
              >
                Linje
              </button>
              <button
                type="button"
                className={
                  !useLine
                    ? "bg-gray-900 px-3 leading-8 text-white dark:bg-white dark:text-gray-900"
                    : "px-3 leading-8 text-gray-700 dark:text-zinc-300"
                }
                onClick={() => onChartTypeChange("bar")}
              >
                Stapel
              </button>
            </div>
          ) : null}
        </div>

        <div className="h-[280px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={chart.points}
              layout={isHorizontalBar ? "vertical" : undefined}
              margin={{
                top: dual && isHorizontalBar ? 20 : 8,
                right: dual && !isHorizontalBar ? 48 : 12,
                left: 4,
                bottom: 8,
              }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
              {isHorizontalBar ? (
                <>
                  <XAxis
                    type="number"
                    xAxisId="bottom"
                    orientation="bottom"
                    tickFormatter={(v) => formatY(Number(v), chart.yFormat)}
                    tick={{ fontSize: 11 }}
                  />
                  {dual ? (
                    <XAxis
                      type="number"
                      xAxisId="top"
                      orientation="top"
                      tickFormatter={(v) =>
                        formatY(Number(v), chart.yFormatRight ?? "percent")
                      }
                      tick={{ fontSize: 11, fill: "#2563eb" }}
                    />
                  ) : null}
                  <YAxis
                    type="category"
                    dataKey="label"
                    width={110}
                    tick={{ fontSize: 11 }}
                  />
                </>
              ) : (
                <>
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11 }}
                    interval="preserveStartEnd"
                  />
                  <YAxis
                    yAxisId="left"
                    tickFormatter={(v) => formatY(Number(v), chart.yFormat)}
                    tick={{ fontSize: 11 }}
                    width={56}
                  />
                  {dual ? (
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      tickFormatter={(v) =>
                        formatY(Number(v), chart.yFormatRight ?? "percent")
                      }
                      tick={{ fontSize: 11, fill: "#2563eb" }}
                      width={48}
                    />
                  ) : null}
                </>
              )}
              <Tooltip
                formatter={(value: number, name: string) => {
                  const series = chart.series.find((s) => s.key === name);
                  const fmt = series
                    ? seriesFormat(series, chart)
                    : chart.yFormat;
                  return [formatY(value, fmt), series?.label ?? name];
                }}
                labelFormatter={(_, payload) => {
                  const p = payload?.[0]?.payload as
                    | { label?: string }
                    | undefined;
                  return p?.label ?? "";
                }}
                contentStyle={{
                  borderRadius: 8,
                  border: "1px solid #e5e7eb",
                  fontSize: 12,
                }}
                wrapperClassName={TIP}
              />
              {chart.series.map((s, i) => {
                const color = COLORS[i % COLORS.length];
                const onRight = dual && s.yAxisId === "right";

                if (isHorizontalBar) {
                  if (onRight) {
                    return (
                      <Scatter
                        key={s.key}
                        dataKey={s.key}
                        name={s.key}
                        fill={color}
                        xAxisId="top"
                        isAnimationActive={false}
                      />
                    );
                  }
                  return (
                    <Bar
                      key={s.key}
                      dataKey={s.key}
                      name={s.key}
                      fill={color}
                      xAxisId="bottom"
                      isAnimationActive={false}
                      radius={[0, 3, 3, 0]}
                    />
                  );
                }

                const yAxisId = dual ? (s.yAxisId ?? "left") : "left";
                if (useLine) {
                  return (
                    <Line
                      key={s.key}
                      type="monotone"
                      dataKey={s.key}
                      name={s.key}
                      stroke={color}
                      strokeWidth={2}
                      dot={false}
                      isAnimationActive={false}
                      yAxisId={yAxisId}
                    />
                  );
                }
                return (
                  <Bar
                    key={s.key}
                    dataKey={s.key}
                    name={s.key}
                    fill={color}
                    isAnimationActive={false}
                    yAxisId={yAxisId}
                    {...(chart.series.length === 1
                      ? {
                          radius: [4, 4, 0, 0] as [
                            number,
                            number,
                            number,
                            number,
                          ],
                        }
                      : {})}
                  />
                );
              })}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}

