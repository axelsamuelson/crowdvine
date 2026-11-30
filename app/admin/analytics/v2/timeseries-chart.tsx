"use client";

import { useMemo, useRef, useState, type ReactNode } from "react";
import {
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AlertTriangle } from "lucide-react";
import type { AnalyticsV2Grain } from "@/lib/analytics/v2/filters";
import { formatSvNumber, formatSvPercent } from "@/lib/analytics/v2/labels";
import { stockholmTodayDateKey } from "@/lib/analytics/stockholm-time";
import {
  buildChartRows,
  formatPeriodDelta,
  formatPeriodValue,
  groupAnnotationsByBucket,
  periodShare,
  sumMetric,
  type ChartAnnotation,
  type ChartMode,
  type ChartRow,
  type MetricKey,
  type SeriesLike,
} from "@/lib/analytics/v2/timeseries";
import { lowNLevel } from "@/lib/analytics/v2/wilson";

/** Rollup purchases stay out of the chart until the purchase link is exact. */
export const SHOW_PURCHASES = false;

const METRICS: Array<{ key: MetricKey; label: string }> = [
  { key: "sessions", label: "Sessioner" },
  { key: "engaged", label: "Engagerade" },
  { key: "plp", label: "PLP" },
  { key: "pdp", label: "PDP" },
  { key: "cart", label: "Varukorg" },
  { key: "checkout", label: "Kassa" },
  ...(SHOW_PURCHASES
    ? [{ key: "purchases" as const, label: "Köp" }]
    : []),
];

const CATEGORY_ORDER = [
  "release",
  "campaign",
  "kampanj",
  "seo",
  "tiktok",
  "b2b",
  "product",
  "incident",
  "other",
];

const CATEGORY_LABELS: Record<string, string> = {
  seo: "SEO",
  tiktok: "TikTok",
  b2b: "B2B",
  product: "Produkt",
  other: "Övrigt",
  release: "Release",
  campaign: "Kampanj",
  incident: "Incident",
  kampanj: "Kampanj",
};

const TIP =
  "max-w-xs rounded-lg border border-gray-200 bg-white p-3 text-sm tabular-nums text-gray-900 shadow-lg dark:border-zinc-700 dark:bg-[#1F1F23] dark:text-white";

const ACTIVE_PILL =
  "rounded-md bg-gray-900 px-3 py-1.5 text-sm text-white dark:bg-white dark:text-gray-900";
const IDLE_PILL = "rounded-md px-3 py-1.5 text-sm text-gray-500";

function categoryLabel(category: string): string {
  return CATEGORY_LABELS[category] ?? category;
}

function DailyDot(props: { cx?: number; cy?: number }) {
  const { cx, cy } = props;
  if (cx == null || cy == null || !Number.isFinite(cx) || !Number.isFinite(cy)) {
    return null;
  }
  return (
    <circle
      cx={cx}
      cy={cy}
      r={2.5}
      className="text-gray-300 dark:text-zinc-700"
      fill="currentColor"
      stroke="none"
    />
  );
}

function ShareValue({
  metric,
  sessions,
}: {
  metric: number;
  sessions: number;
}) {
  const level = lowNLevel(sessions);
  if (level === "hide") return <span>För få besök</span>;
  const value = sessions > 0 ? metric / sessions : null;
  if (level === "caution") {
    return (
      <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300">
        <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden />
        {formatSvPercent(value)}
      </span>
    );
  }
  return <span>{formatSvPercent(value)}</span>;
}

export function TimeseriesChart({
  series,
  previousSeries,
  annotations,
  annotationsError,
  grain,
  onBucketClick,
  table,
  notes,
}: {
  series: SeriesLike[];
  previousSeries: SeriesLike[] | null;
  annotations: ChartAnnotation[];
  annotationsError: string | null;
  grain: AnalyticsV2Grain;
  onBucketClick: (bucket: string) => void;
  table: ReactNode;
  notes: ReactNode;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState<MetricKey[]>(["sessions"]);
  const [mode, setMode] = useState<ChartMode>("count");
  const [hiddenCategories, setHiddenCategories] = useState<Set<string>>(
    () => new Set(["release"]),
  );
  const [showTable, setShowTable] = useState(false);
  const [markerTip, setMarkerTip] = useState<{
    x: number;
    y: number;
    items: ChartAnnotation[];
  } | null>(null);

  const shareAllowed = grain === "week" || grain === "month";
  const effectiveMode: ChartMode = shareAllowed ? mode : "count";
  const primary = selected[0] ?? "sessions";
  const secondary = selected[1] ?? null;
  const today = stockholmTodayDateKey();
  const primaryLabel = METRICS.find((m) => m.key === primary)?.label ?? primary;
  const secondaryLabel = secondary
    ? (METRICS.find((m) => m.key === secondary)?.label ?? secondary)
    : null;

  const rows = useMemo(
    () =>
      buildChartRows({
        series,
        previous: previousSeries,
        grain,
        mode: effectiveMode,
        primary,
        secondary,
        today,
      }),
    [series, previousSeries, grain, effectiveMode, primary, secondary, today],
  );

  const categories = useMemo(() => {
    const present = new Set(annotations.map((a) => a.category));
    const known = CATEGORY_ORDER.filter((c) => present.has(c));
    const rest = [...present]
      .filter((c) => !CATEGORY_ORDER.includes(c))
      .sort();
    return [...known, ...rest];
  }, [annotations]);

  const markers = useMemo(() => {
    const buckets = new Set(rows.map((row) => row.bucket));
    return groupAnnotationsByBucket(
      annotations,
      grain,
      hiddenCategories,
      buckets,
    );
  }, [annotations, grain, hiddenCategories, rows]);

  const primaryTotal =
    effectiveMode === "share"
      ? periodShare(series, primary)
      : sumMetric(series, primary);
  const primaryPrev =
    previousSeries == null
      ? null
      : effectiveMode === "share"
        ? periodShare(previousSeries, primary)
        : sumMetric(previousSeries, primary);
  const secondaryTotal =
    secondary == null
      ? null
      : effectiveMode === "share"
        ? periodShare(series, secondary)
        : sumMetric(series, secondary);
  const secondaryPrev =
    secondary == null || previousSeries == null
      ? null
      : effectiveMode === "share"
        ? periodShare(previousSeries, secondary)
        : sumMetric(previousSeries, secondary);
  const primaryDelta = previousSeries
    ? formatPeriodDelta(primaryTotal ?? 0, primaryPrev, effectiveMode)
    : null;
  const secondaryDelta =
    secondary && previousSeries
      ? formatPeriodDelta(secondaryTotal ?? 0, secondaryPrev, effectiveMode)
      : null;

  const help =
    grain === "day"
      ? "Linjen är 7-dagars glidande medel. Punkterna är dagsvärdet."
      : grain === "week"
        ? "En punkt per vecka."
        : "En punkt per månad.";

  function toggleMetric(key: MetricKey) {
    setSelected((current) => {
      if (current.includes(key)) {
        if (current.length === 1) return current;
        return current.filter((item) => item !== key);
      }
      if (current.length >= 2) return [current[0]!, key];
      return [...current, key];
    });
  }

  function toggleCategory(category: string) {
    setHiddenCategories((current) => {
      const next = new Set(current);
      if (next.has(category)) next.delete(category);
      else next.add(category);
      return next;
    });
  }

  function showMarkerTip(target: Element, items: ChartAnnotation[]) {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const wrapBox = wrap.getBoundingClientRect();
    const box = target.getBoundingClientRect();
    setMarkerTip({
      x: box.left - wrapBox.left + box.width / 2,
      y: box.top - wrapBox.top,
      items,
    });
  }

  return (
    <section className="rounded-xl border border-gray-200 bg-white p-6 dark:border-[#1F1F23] dark:bg-[#0F0F12]">
      <div className="mb-4 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-gray-900 dark:text-white">
            Utveckling över tid
          </h2>
          <p className="mt-1 text-xs text-gray-500">
            {help}
            {effectiveMode === "share" ? " Andel av sessioner." : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-6">
          <div>
            <p className="text-xs font-medium text-gray-500">{primaryLabel}</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-gray-900 dark:text-white">
              {formatPeriodValue(primaryTotal, effectiveMode)}
            </p>
            {primaryDelta ? (
              <p className="mt-1 text-xs tabular-nums text-gray-500">
                {primaryDelta}
              </p>
            ) : null}
          </div>
          {secondary && secondaryLabel ? (
            <div>
              <p className="text-xs font-medium text-gray-500">
                {secondaryLabel}
              </p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-gray-500">
                {formatPeriodValue(secondaryTotal, effectiveMode)}
              </p>
              {secondaryDelta ? (
                <p className="mt-1 text-xs tabular-nums text-gray-500">
                  {secondaryDelta}
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1" role="group" aria-label="Mått">
          {METRICS.map((metric) => {
            const on = selected.includes(metric.key);
            return (
              <button
                key={metric.key}
                type="button"
                aria-pressed={on}
                onClick={() => toggleMetric(metric.key)}
                className={on ? ACTIVE_PILL : IDLE_PILL}
              >
                {metric.label}
              </button>
            );
          })}
        </div>
        {shareAllowed ? (
          <div className="flex gap-1 rounded-md border border-gray-200 p-0.5 text-sm dark:border-[#1F1F23]">
            <button
              type="button"
              className={
                effectiveMode === "count"
                  ? "rounded bg-gray-900 px-2.5 py-1 text-white dark:bg-white dark:text-gray-900"
                  : "px-2.5 py-1 text-gray-600"
              }
              onClick={() => setMode("count")}
            >
              Antal
            </button>
            <button
              type="button"
              className={
                effectiveMode === "share"
                  ? "rounded bg-gray-900 px-2.5 py-1 text-white dark:bg-white dark:text-gray-900"
                  : "px-2.5 py-1 text-gray-600"
              }
              onClick={() => setMode("share")}
            >
              Andel
            </button>
          </div>
        ) : null}
      </div>

      {categories.length > 0 ? (
        <div className="mb-3 flex flex-wrap items-center gap-1">
          <span className="mr-1 text-xs text-gray-500">Anteckningar</span>
          {categories.map((category) => {
            const on = !hiddenCategories.has(category);
            return (
              <button
                key={category}
                type="button"
                aria-pressed={on}
                onClick={() => toggleCategory(category)}
                className={
                  on
                    ? "rounded-md bg-gray-900 px-2 py-1 text-xs text-white dark:bg-white dark:text-gray-900"
                    : "rounded-md px-2 py-1 text-xs text-gray-500"
                }
              >
                {categoryLabel(category)}
              </button>
            );
          })}
        </div>
      ) : null}

      {annotationsError ? (
        <div className="mb-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-800/50 dark:bg-amber-900/20 dark:text-amber-100">
          Anteckningarna kunde inte hämtas. Graferna visas utan markeringar.{" "}
          <button
            type="button"
            className="underline"
            onClick={() => window.location.reload()}
          >
            Försök igen
          </button>
        </div>
      ) : null}

      {rows.length === 0 ? (
        <p className="text-sm text-gray-500">Inga besök i perioden.</p>
      ) : (
        <div
          ref={wrapRef}
          className="relative h-80 w-full text-xs text-gray-500 [&_.recharts-cartesian-axis-line]:stroke-gray-200 [&_.recharts-cartesian-axis-tick-value]:fill-gray-500 [&_.recharts-cartesian-grid-horizontal_line]:stroke-gray-200 dark:[&_.recharts-cartesian-axis-line]:stroke-[#1F1F23] dark:[&_.recharts-cartesian-grid-horizontal_line]:stroke-[#1F1F23]"
        >
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={rows}
              margin={{ top: 22, right: 8, left: 0, bottom: 0 }}
              style={{ cursor: "pointer" }}
              onClick={(state, event) => {
                const target = (event as { target?: EventTarget | null })
                  ?.target;
                if (
                  target instanceof Element &&
                  target.closest("[data-annotation-marker]")
                ) {
                  return;
                }
                const bucket = (
                  state as { activePayload?: Array<{ payload?: ChartRow }> }
                )?.activePayload?.[0]?.payload?.bucket;
                if (bucket) onBucketClick(bucket);
              }}
            >
              <CartesianGrid
                vertical={false}
                strokeDasharray="3 3"
                stroke="currentColor"
              />
              <XAxis
                dataKey="bucket"
                tickFormatter={(bucket: string) =>
                  rows.find((row) => row.bucket === bucket)?.label ?? bucket
                }
                tick={{ fontSize: 12, fill: "currentColor" }}
                tickLine={false}
                interval="preserveStartEnd"
                stroke="currentColor"
              />
              <YAxis
                tickFormatter={(value: number) =>
                  effectiveMode === "share"
                    ? formatSvPercent(value)
                    : formatSvNumber(value)
                }
                tick={{ fontSize: 12, fill: "currentColor" }}
                tickLine={false}
                width={effectiveMode === "share" ? 56 : 40}
                allowDecimals={effectiveMode === "share" || grain === "day"}
                stroke="currentColor"
              />
              <Tooltip
                cursor={{ stroke: "currentColor", strokeOpacity: 0.35 }}
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const row = payload[0]?.payload as ChartRow | undefined;
                  if (!row) return null;
                  return (
                    <div className={TIP}>
                      <p className="font-medium">
                        {row.title}
                        {row.incomplete ? " (pågår)" : ""}
                      </p>
                      <MetricTip
                        label={primaryLabel}
                        raw={row.primaryRaw}
                        plot={row.primaryPlot}
                        sessions={row.sessions}
                        grain={grain}
                        mode={effectiveMode}
                      />
                      {secondaryLabel && row.secondaryRaw != null ? (
                        <MetricTip
                          label={secondaryLabel}
                          raw={row.secondaryRaw}
                          plot={row.secondaryPlot}
                          sessions={row.sessions}
                          grain={grain}
                          mode={effectiveMode}
                        />
                      ) : null}
                      {row.previousPlot != null ? (
                        <p className="mt-1 text-gray-500">
                          Föregående
                          {grain === "day" && effectiveMode === "count"
                            ? ", 7-dagars medel"
                            : ""}
                          :{" "}
                          {effectiveMode === "share"
                            ? formatSvPercent(row.previousPlot)
                            : formatSvNumber(row.previousPlot)}
                        </p>
                      ) : null}
                    </div>
                  );
                }}
              />
              {previousSeries ? (
                <Line
                  type="linear"
                  dataKey="previousPlot"
                  stroke="currentColor"
                  strokeWidth={1.5}
                  strokeDasharray="4 3"
                  dot={false}
                  connectNulls={false}
                  isAnimationActive={false}
                  className="text-gray-400 dark:text-zinc-600"
                />
              ) : null}
              <Line
                type="linear"
                dataKey="primarySolid"
                stroke="currentColor"
                strokeWidth={2}
                dot={false}
                connectNulls={false}
                isAnimationActive={false}
                className="text-gray-900 dark:text-white"
              />
              <Line
                type="linear"
                dataKey="primaryDash"
                stroke="currentColor"
                strokeWidth={2}
                strokeDasharray="4 3"
                dot={false}
                connectNulls={false}
                isAnimationActive={false}
                className="text-gray-900 dark:text-white"
              />
              {secondary ? (
                <Line
                  type="linear"
                  dataKey="secondarySolid"
                  stroke="currentColor"
                  strokeWidth={2}
                  dot={false}
                  connectNulls={false}
                  isAnimationActive={false}
                  className="text-gray-500"
                />
              ) : null}
              {secondary ? (
                <Line
                  type="linear"
                  dataKey="secondaryDash"
                  stroke="currentColor"
                  strokeWidth={2}
                  strokeDasharray="4 3"
                  dot={false}
                  connectNulls={false}
                  isAnimationActive={false}
                  className="text-gray-500"
                />
              ) : null}
              {grain === "day" && effectiveMode === "count" ? (
                <Line
                  type="linear"
                  dataKey="primaryDaily"
                  stroke="none"
                  strokeWidth={0}
                  dot={<DailyDot />}
                  activeDot={false}
                  legendType="none"
                  isAnimationActive={false}
                  connectNulls={false}
                />
              ) : null}
              {grain === "day" && effectiveMode === "count" && secondary ? (
                <Line
                  type="linear"
                  dataKey="secondaryDaily"
                  stroke="none"
                  strokeWidth={0}
                  dot={<DailyDot />}
                  activeDot={false}
                  legendType="none"
                  isAnimationActive={false}
                  connectNulls={false}
                />
              ) : null}
              {markers.map((marker) => (
                <ReferenceLine
                  key={marker.bucket}
                  x={marker.bucket}
                  stroke="currentColor"
                  strokeDasharray="3 3"
                  ifOverflow="discard"
                  className="text-gray-300 dark:text-zinc-700"
                  label={(props: { viewBox?: { x?: number; y?: number } }) => (
                    <g data-annotation-marker="">
                      <rect
                        data-annotation-marker=""
                        x={(props.viewBox?.x ?? 0) - 12}
                        y={(props.viewBox?.y ?? 0) - 16}
                        width={24}
                        height={14}
                        fill="transparent"
                        onMouseEnter={(event) =>
                          showMarkerTip(event.currentTarget, marker.items)
                        }
                        onMouseLeave={() => setMarkerTip(null)}
                      />
                      <text
                        data-annotation-marker=""
                        x={props.viewBox?.x ?? 0}
                        y={(props.viewBox?.y ?? 0) - 6}
                        textAnchor="middle"
                        className="fill-gray-500 text-[10px]"
                        fontSize={10}
                      >
                        {marker.items.length}
                      </text>
                    </g>
                  )}
                />
              ))}
            </ComposedChart>
          </ResponsiveContainer>
          {markerTip ? (
            <div
              className={`pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-full ${TIP}`}
              style={{ left: markerTip.x, top: markerTip.y - 6 }}
            >
              {markerTip.items.map((item) => (
                <div key={item.id} className="mt-2 first:mt-0">
                  <p className="font-medium">{item.label}</p>
                  <p className="text-xs text-gray-500">
                    {categoryLabel(item.category)} · {item.date}
                  </p>
                  {item.url ? (
                    <p className="truncate text-xs text-gray-500">{item.url}</p>
                  ) : null}
                </div>
              ))}
            </div>
          ) : null}
        </div>
      )}

      <div className="mt-3">
        <button
          type="button"
          className="text-sm text-gray-600 underline dark:text-gray-300"
          aria-expanded={showTable}
          onClick={() => setShowTable((open) => !open)}
        >
          {showTable ? "Dölj tabell" : "Visa som tabell"}
        </button>
      </div>
      {showTable ? <div className="mt-4">{table}</div> : null}
      {notes}
    </section>
  );
}

function MetricTip({
  label,
  raw,
  plot,
  sessions,
  grain,
  mode,
}: {
  label: string;
  raw: number;
  plot: number | null;
  sessions: number;
  grain: AnalyticsV2Grain;
  mode: ChartMode;
}) {
  return (
    <div className="mt-1">
      <p>
        {label}: {formatSvNumber(raw)}
      </p>
      {grain === "day" && mode === "count" ? (
        <p>
          7-dagars medel: {plot == null ? "—" : formatSvNumber(plot)}
        </p>
      ) : null}
      {mode === "share" ? (
        <p className="inline-flex items-center gap-1">
          Andel: <ShareValue metric={raw} sessions={sessions} />
        </p>
      ) : null}
    </div>
  );
}
