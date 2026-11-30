"use client";

import { useSearchParams } from "next/navigation";
import { TimeseriesChart } from "@/app/admin/analytics/v2/timeseries-chart";
import { addDays, type SeriesLike } from "@/lib/analytics/v2/timeseries";

function buildSeries(scale: number): SeriesLike[] {
  return Array.from({ length: 28 }, (_, i) => {
    const date = addDays("2026-11-01", i);
    const sessions = Math.max(
      4,
      Math.round((18 + 10 * Math.sin(i / 2.6) + i * 0.6) * scale),
    );
    return {
      day: date,
      bucket: date,
      sessions,
      engaged: Math.round(sessions * 0.42),
      plp: Math.round(sessions * 0.55),
      pdp: Math.round(sessions * 0.28),
      cart: Math.round(sessions * 0.08),
      checkout: Math.round(sessions * 0.04),
      purchases: 0,
    };
  });
}

/** Dev-only fixture so the overview chart can be reviewed without an admin session. */
export function AnalyticsTimeseriesPreview() {
  const theme = useSearchParams().get("theme");
  const dark = theme === "dark";
  const series = buildSeries(1);
  const previousSeries = buildSeries(0.72);

  return (
    <div className={dark ? "dark" : undefined}>
      <div className="min-h-screen bg-white px-6 py-8 text-gray-900 dark:bg-[#0F0F12] dark:text-zinc-100">
        <div className="mx-auto max-w-5xl">
          <TimeseriesChart
            series={series}
            previousSeries={previousSeries}
            grain="day"
            annotationsError={null}
            onBucketClick={() => {}}
            annotations={[
              {
                id: "campaign",
                date: "2026-11-12",
                label: "Nyhetsbrev",
                category: "campaign",
                url: "https://pactwines.com",
              },
              {
                id: "release",
                date: "2026-11-20",
                label: "Dold release",
                category: "release",
              },
            ]}
            table={
              <p className="text-sm text-gray-500">
                Tabellen visas här när knappen är öppen.
              </p>
            }
            notes={
              <ul className="mt-4 space-y-1 text-xs text-gray-600 dark:text-gray-400">
                <li>
                  <span className="font-medium">2026-11-12</span> — Nyhetsbrev
                </li>
              </ul>
            }
          />
        </div>
      </div>
    </div>
  );
}
