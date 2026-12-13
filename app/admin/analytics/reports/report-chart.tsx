"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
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

const COLORS = [
  "#111827",
  "#2563eb",
  "#059669",
  "#d97706",
  "#db2777",
  "#7c3aed",
  "#0d9488",
  "#dc2626",
  "#6b7280",
];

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

export function ReportChartView({ chart }: { chart: ReportChart }) {
  const ChartCmp = chart.type === "line" ? LineChart : BarChart;
  const isHorizontalBar = chart.type === "bar_horizontal";
  const dual = !!chart.dualAxis && !isHorizontalBar;

  return (
    <div className="h-[320px] w-full rounded-xl border border-gray-200 bg-white p-3 dark:border-[#1F1F23] dark:bg-[#0F0F12]">
      <ResponsiveContainer width="100%" height="100%">
        <ChartCmp
          data={chart.points}
          layout={isHorizontalBar ? "vertical" : undefined}
          margin={{ top: 8, right: dual ? 48 : 12, left: 4, bottom: 8 }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
          {isHorizontalBar ? (
            <>
              <XAxis
                type="number"
                tickFormatter={(v) => formatY(Number(v), chart.yFormat)}
                tick={{ fontSize: 11 }}
              />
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
                  tick={{ fontSize: 11 }}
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
              const p = payload?.[0]?.payload as { label?: string } | undefined;
              return p?.label ?? "";
            }}
            contentStyle={{
              borderRadius: 8,
              border: "1px solid #e5e7eb",
              fontSize: 12,
            }}
          />
          {chart.series.length > 1 ? (
            <Legend
              formatter={(value) => {
                const series = chart.series.find((s) => s.key === value);
                return series?.label ?? value;
              }}
            />
          ) : null}
          {chart.series.map((s, i) => {
            const yAxisId = dual ? (s.yAxisId ?? "left") : "left";
            if (chart.type === "line") {
              return (
                <Line
                  key={s.key}
                  type="monotone"
                  dataKey={s.key}
                  name={s.key}
                  stroke={COLORS[i % COLORS.length]}
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                  yAxisId={isHorizontalBar ? undefined : yAxisId}
                />
              );
            }
            return (
              <Bar
                key={s.key}
                dataKey={s.key}
                name={s.key}
                fill={COLORS[i % COLORS.length]}
                isAnimationActive={false}
                yAxisId={isHorizontalBar ? undefined : yAxisId}
                {...(!isHorizontalBar && chart.series.length === 1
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
        </ChartCmp>
      </ResponsiveContainer>
    </div>
  );
}
