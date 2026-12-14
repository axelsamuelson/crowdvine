"use client";

import type { ReactNode } from "react";
import { useEffect, useState } from "react";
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
import { formatSvNumber, formatSvPercent } from "@/lib/analytics/v2/labels";
import type {
  ReportChart,
  ReportChartSeries,
} from "@/lib/analytics/v2/reports/query";
import type { ReportChartType } from "@/lib/analytics/v2/reports/config";

/** Light / dark series pairs (gray-900↔zinc-100, blue, emerald, amber, gray). */
const COLORS_LIGHT = [
  "#111827", // gray-900
  "#2563eb", // blue-600
  "#059669", // emerald-600
  "#d97706", // amber-600
  "#9ca3af", // gray-400
];
const COLORS_DARK = [
  "#f4f4f5", // zinc-100
  "#60a5fa", // blue-400
  "#34d399", // emerald-400
  "#fbbf24", // amber-400
  "#a1a1aa", // zinc-400
];

const TIP =
  "max-w-xs rounded-lg border border-gray-200 bg-white p-3 text-sm tabular-nums text-gray-900 shadow-lg dark:border-zinc-700 dark:bg-[#1F1F23] dark:text-white";

const CHART_AXIS_CLASS =
  "text-xs text-gray-500 [&_.recharts-cartesian-axis-line]:stroke-gray-200 [&_.recharts-cartesian-axis-tick-value]:fill-gray-500 [&_.recharts-cartesian-grid-horizontal_line]:stroke-gray-200 [&_.recharts-cartesian-grid-vertical_line]:stroke-gray-200 dark:text-zinc-400 dark:[&_.recharts-cartesian-axis-line]:stroke-[#1F1F23] dark:[&_.recharts-cartesian-axis-tick-value]:fill-zinc-400 dark:[&_.recharts-cartesian-grid-horizontal_line]:stroke-[#1F1F23] dark:[&_.recharts-cartesian-grid-vertical_line]:stroke-[#1F1F23]";

function formatY(
  value: number | null | undefined,
  yFormat: ReportChart["yFormat"],
) {
  if (value == null || Number.isNaN(value)) return "—";
  if (yFormat === "percent") return formatSvPercent(value);
  // Axis ticks: whole kronor (formatSvSek adds ,00 which crowds dual axes).
  if (yFormat === "sek") return `${formatSvNumber(Math.round(value))} kr`;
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

function useIsDark(): boolean {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const root = document.documentElement;
    const sync = () => setDark(root.classList.contains("dark"));
    sync();
    const obs = new MutationObserver(sync);
    obs.observe(root, { attributes: true, attributeFilter: ["class"] });
    return () => obs.disconnect();
  }, []);
  return dark;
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
  captionMode?: "all" | "first";
  extraMetricsInTable?: boolean;
  chartType?: ReportChartType;
  onChartTypeChange?: (t: "line" | "bar") => void;
  showLineBarToggle?: boolean;
  truncationBanner?: ReactNode;
}) {
  const isDark = useIsDark();
  const COLORS = isDark ? COLORS_DARK : COLORS_LIGHT;
  const isHorizontalBar = chart.type === "bar_horizontal";
  const dual = !!chart.dualAxis;
  const activeType = chartType ?? chart.type;
  const useLine = activeType === "line" && !isHorizontalBar;
  const leftAxisWidth =
    chart.yFormat === "sek" ? 84 : chart.yFormat === "percent" ? 64 : 56;
  const rightAxisWidth =
    chart.yFormatRight === "sek"
      ? 84
      : chart.yFormatRight === "percent"
        ? 64
        : 56;
  const tickFill = isDark ? "#a1a1aa" : "#6b7280"; // zinc-400 / gray-500
  const rightTickFill = isDark ? "#60a5fa" : "#2563eb";
  const gridStroke = isDark ? "#1F1F23" : "#e5e7eb";
  const axisStroke = isDark ? "#1F1F23" : "#e5e7eb";

  const caption = (
    <span className="text-xs font-medium text-gray-500 dark:text-zinc-400">
      {captionMode === "first"
        ? "Grafen visar första måttet:"
        : "Grafen visar:"}
    </span>
  );

  const legendItems = (
    <>
      {chart.series.map((s, i) => {
        const hint = axisHint(s, chart, isHorizontalBar);
        return (
          <span
            key={s.key}
            className="inline-flex items-center gap-1.5 whitespace-nowrap text-gray-900 dark:text-zinc-100"
          >
            <span
              className="h-0.5 w-4 shrink-0 rounded-sm"
              style={{ backgroundColor: COLORS[i % COLORS.length] }}
              aria-hidden
            />
            {s.label}
            {hint ? (
              <span className="whitespace-nowrap text-xs text-gray-500 dark:text-zinc-400">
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
    </>
  );

  const lineBarToggle =
    showLineBarToggle && onChartTypeChange && !isHorizontalBar ? (
      <div className="inline-flex h-8 shrink-0 overflow-hidden rounded-md border border-gray-200 text-xs dark:border-[#1F1F23]">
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
    ) : null;

  return (
    <div className="space-y-2">
      {truncationBanner}
      <div className="rounded-xl border border-gray-200 bg-white p-4 dark:border-[#1F1F23] dark:bg-[#0F0F12]">
        <div className="mb-3">
          {/* <640: caption + toggle on one row; legend full width below */}
          <div className="flex items-center justify-between gap-3 sm:hidden">
            {caption}
            {lineBarToggle}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm sm:hidden">
            {legendItems}
          </div>

          {/* ≥640: caption + legend left (may wrap), toggle top-right */}
          <div className="hidden items-start justify-between gap-3 sm:flex">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1.5 text-sm">
              {caption}
              {legendItems}
            </div>
            {lineBarToggle}
          </div>
        </div>

        <div className={`h-[300px] w-full ${CHART_AXIS_CLASS}`}>
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={chart.points}
              layout={isHorizontalBar ? "vertical" : undefined}
              margin={{
                top: dual && isHorizontalBar ? 28 : 16,
                right: dual && !isHorizontalBar ? 12 : 12,
                left: 4,
                bottom: 8,
              }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                stroke={gridStroke}
                vertical={!isHorizontalBar}
              />
              {/* Axes must be direct ComposedChart children — Recharts skips Fragment children. */}
              {isHorizontalBar ? (
                <XAxis
                  type="number"
                  xAxisId="bottom"
                  orientation="bottom"
                  tickFormatter={(v) => formatY(Number(v), chart.yFormat)}
                  tick={{ fontSize: 11, fill: tickFill }}
                  tickLine={false}
                  stroke={axisStroke}
                />
              ) : (
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: tickFill }}
                  tickLine={false}
                  interval="preserveStartEnd"
                  stroke={axisStroke}
                />
              )}
              {isHorizontalBar && dual ? (
                <XAxis
                  type="number"
                  xAxisId="top"
                  orientation="top"
                  tickFormatter={(v) =>
                    formatY(Number(v), chart.yFormatRight ?? "percent")
                  }
                  tick={{ fontSize: 11, fill: rightTickFill }}
                  tickLine={false}
                  stroke={axisStroke}
                />
              ) : null}
              {isHorizontalBar ? (
                <YAxis
                  type="category"
                  dataKey="label"
                  width={120}
                  tick={{ fontSize: 11, fill: tickFill }}
                  tickLine={false}
                  stroke={axisStroke}
                />
              ) : (
                <YAxis
                  yAxisId="left"
                  orientation="left"
                  domain={[0, "auto"]}
                  tickCount={5}
                  tickFormatter={(v) => formatY(Number(v), chart.yFormat)}
                  tick={{ fontSize: 11, fill: tickFill }}
                  tickLine={false}
                  width={leftAxisWidth}
                  stroke={axisStroke}
                  allowDecimals={chart.yFormat === "percent"}
                />
              )}
              {!isHorizontalBar && dual ? (
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  domain={[0, "auto"]}
                  tickCount={5}
                  tickFormatter={(v) =>
                    formatY(Number(v), chart.yFormatRight ?? "percent")
                  }
                  tick={{ fontSize: 11, fill: rightTickFill }}
                  tickLine={false}
                  width={rightAxisWidth}
                  stroke={axisStroke}
                  allowDecimals={chart.yFormatRight === "percent"}
                />
              ) : null}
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
                      type="monotoneX"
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
