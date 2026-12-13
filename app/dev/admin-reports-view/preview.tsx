"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AdminLayoutClient } from "@/app/admin/admin-layout-client";
import { ReportBuilder } from "@/app/admin/analytics/reports/report-builder";
import {
  ReportEmptyState,
  ReportQueryError,
} from "@/app/admin/analytics/reports/report-states";
import { ReportTruncationBanner } from "@/app/admin/analytics/reports/report-table";
import type { ReportConfig } from "@/lib/analytics/v2/reports/config";
import {
  ADMIN_NAV_HIDDEN_KEY,
  ADMIN_REPORT_PANEL_HIDDEN_KEY,
} from "@/lib/admin/panel-visibility";

function weekRows() {
  const weeks = [
    ["2026-08-03", 24, 22, 0.125, 0, 0],
    ["2026-08-10", 46, 40, 0.304, 0, 0],
    ["2026-08-17", 52, 47, 0.077, 0, 0],
    ["2026-08-24", 58, 50, 0.414, 0, 0],
    ["2026-08-31", 49, 44, 0.367, 0, 0],
    ["2026-09-07", 63, 54, 0.556, 0, 0],
    ["2026-09-14", 71, 64, 0.479, 0, 0],
    ["2026-09-21", 55, 48, 0.636, 0, 0],
    ["2026-09-28", 68, 59, 0.397, 0, 0],
    ["2026-10-05", 74, 66, 0.284, 0, 0],
    ["2026-10-12", 80, 69, 0.512, 0, 0],
    ["2026-10-19", 92, 81, 0.435, 0, 0],
    ["2026-10-26", 110, 94, 0.327, 1, 0.0091],
    ["2026-11-02", 138, 120, 0.58, 0, 0],
    ["2026-11-09", 165, 142, 0.461, 2, 0.0121],
    ["2026-11-16", 152, 134, 0.217, 0, 0],
    ["2026-11-23", 141, 123, 0.369, 1, 0.0071],
    ["2026-11-30", 136, 116, 0.603, 0, 0],
    ["2026-12-07", 96, 85, 0.406, 2, 0.0208],
  ] as const;
  return weeks.map(([d1, sessions, visitors, engagement_rate, purchase_sessions, conversion_rate]) => ({
    d1,
    sessions,
    visitors,
    engagement_rate,
    purchase_sessions,
    conversion_rate,
    row_sessions: sessions,
  }));
}

function monthKrRows() {
  return [
    {
      d1: "2026-10",
      purchases_net: 2,
      purchase_value_net_sek: 3200,
      row_sessions: 40,
    },
    {
      d1: "2026-11",
      purchases_net: 3,
      purchase_value_net_sek: 4800,
      row_sessions: 55,
    },
    {
      d1: "2026-12",
      purchases_net: 1,
      purchase_value_net_sek: 1500,
      row_sessions: 28,
    },
  ];
}

function weeklyConfig(): ReportConfig {
  return {
    site: "pact",
    datePreset: "custom",
    from: "2026-08-07",
    to: "2026-12-09",
    dimensions: ["week"],
    metrics: [
      "sessions",
      "visitors",
      "engagement_rate",
      "purchase_sessions",
      "conversion_rate",
    ],
    market: "all",
    invited: "include",
    sortKey: "week",
    sortDir: "asc",
    chartType: "line",
    description: "Besök, engagemang och köp per vecka. Rena besök, PACT. MOCK/TEST.",
  };
}

function krConfig(): ReportConfig {
  return {
    site: "pact",
    datePreset: "custom",
    from: "2026-08-07",
    to: "2026-12-09",
    dimensions: ["month"],
    metrics: ["purchases_net", "purchase_value_net_sek"],
    market: "all",
    invited: "include",
    sortKey: "month",
    sortDir: "asc",
    chartType: "bar",
    description: "Köpvärde netto + reservationer netto. MOCK/TEST.",
  };
}

function mockQueryPayload(mode: string) {
  if (mode === "empty") {
    return {
      columns: [
        { key: "d1", label: "Vecka", kind: "dimension", format: "text" },
        { key: "sessions", label: "Besök", kind: "metric", metric: "sessions", format: "number" },
      ],
      rows: [],
      totals: { sessions: 0 },
      chart: {
        type: "line",
        xKey: "x",
        series: [{ key: "sessions", label: "Besök", format: "number" }],
        points: [],
        yFormat: "number",
        dualAxis: false,
      },
      status: {
        clean_before_filters: 12,
        clean_after_filters: 0,
        unlinked_purchases: 0,
        refreshed_at: "2026-12-09T16:00:00.000Z",
        truncated: false,
        total_rows: 0,
      },
      warnings: [],
    };
  }

  if (mode === "truncated") {
    const rows = Array.from({ length: 20 }, (_, i) => ({
      d1: `2026-10-${String(10 + (i % 20)).padStart(2, "0")}`,
      d2: `/exempel-${String.fromCharCode(97 + (i % 26))}`,
      sessions: 30 + i,
      row_sessions: 30 + i,
    }));
    return {
      columns: [
        { key: "d1", label: "Dag", kind: "dimension", format: "text" },
        { key: "d2", label: "Landningssida", kind: "dimension", format: "text" },
        { key: "sessions", label: "Besök", kind: "metric", metric: "sessions", format: "number" },
      ],
      rows,
      totals: { sessions: 1670 },
      chart: {
        type: "line",
        xKey: "x",
        series: [{ key: "sessions", label: "Besök", format: "number" }],
        points: rows.map((r) => ({
          x: r.d1,
          label: r.d1,
          sessions: r.sessions,
        })),
        yFormat: "number",
        dualAxis: false,
      },
      status: {
        clean_before_filters: 1971,
        clean_after_filters: 1670,
        unlinked_purchases: 0,
        refreshed_at: "2026-12-09T16:00:00.000Z",
        truncated: true,
        total_rows: 1240,
      },
      warnings: [],
    };
  }

  if (mode === "kr") {
    const rows = monthKrRows();
    return {
      columns: [
        { key: "d1", label: "Månad", kind: "dimension", format: "text" },
        {
          key: "purchases_net",
          label: "Slutförda reservationer (netto)",
          kind: "metric",
          metric: "purchases_net",
          format: "number",
        },
        {
          key: "purchase_value_net_sek",
          label: "Köpvärde netto (SEK)",
          kind: "metric",
          metric: "purchase_value_net_sek",
          format: "sek",
        },
      ],
      rows,
      totals: { purchases_net: 6, purchase_value_net_sek: 9500 },
      chart: {
        type: "bar",
        xKey: "x",
        series: [
          {
            key: "purchases_net",
            label: "Slutförda reservationer (netto)",
            yAxisId: "left",
            format: "number",
          },
          {
            key: "purchase_value_net_sek",
            label: "Köpvärde netto (SEK)",
            yAxisId: "right",
            format: "sek",
          },
        ],
        points: rows.map((r) => ({
          x: r.d1,
          label: r.d1,
          purchases_net: r.purchases_net,
          purchase_value_net_sek: r.purchase_value_net_sek,
        })),
        yFormat: "number",
        yFormatRight: "sek",
        dualAxis: true,
      },
      status: {
        clean_before_filters: 1971,
        clean_after_filters: 1670,
        unlinked_purchases: 0,
        refreshed_at: "2026-12-09T16:00:00.000Z",
        truncated: false,
        total_rows: 3,
      },
      warnings: [],
    };
  }

  const rows = weekRows();
  return {
    columns: [
      { key: "d1", label: "Vecka", kind: "dimension", format: "text" },
      { key: "sessions", label: "Besök", kind: "metric", metric: "sessions", format: "number" },
      { key: "visitors", label: "Unika besökare", kind: "metric", metric: "visitors", format: "number" },
      {
        key: "engagement_rate",
        label: "Engagemangsgrad",
        kind: "metric",
        metric: "engagement_rate",
        format: "percent",
      },
      {
        key: "purchase_sessions",
        label: "Köp-sessioner",
        kind: "metric",
        metric: "purchase_sessions",
        format: "number",
      },
      {
        key: "conversion_rate",
        label: "Konvertering",
        kind: "metric",
        metric: "conversion_rate",
        format: "percent",
      },
    ],
    rows,
    totals: {
      sessions: 1670,
      visitors: 1371,
      engagement_rate: 0.416,
      purchase_sessions: 6,
      conversion_rate: 0.0036,
    },
    chart: {
      type: "line",
      xKey: "x",
      series: [
        { key: "sessions", label: "Besök", yAxisId: "left", format: "number" },
        {
          key: "visitors",
          label: "Unika besökare",
          yAxisId: "left",
          format: "number",
        },
        {
          key: "engagement_rate",
          label: "Engagemangsgrad",
          yAxisId: "right",
          format: "percent",
        },
        {
          key: "purchase_sessions",
          label: "Köp-sessioner",
          yAxisId: "left",
          format: "number",
        },
        {
          key: "conversion_rate",
          label: "Konvertering",
          yAxisId: "right",
          format: "percent",
        },
      ],
      points: rows.map((r) => ({
        x: r.d1,
        label: r.d1,
        sessions: r.sessions,
        visitors: r.visitors,
        engagement_rate: r.engagement_rate,
        purchase_sessions: r.purchase_sessions,
        conversion_rate: r.conversion_rate,
      })),
      yFormat: "number",
      yFormatRight: "percent",
      dualAxis: true,
    },
    status: {
      clean_before_filters: 1971,
      clean_after_filters: 1670,
      unlinked_purchases: 1,
      refreshed_at: "2026-12-09T16:00:00.000Z",
      truncated: false,
      total_rows: rows.length,
    },
    warnings: [],
  };
}

/** Dev-only fixture: report view inside admin shell with mocked query data (TEST). */
export function AdminReportsViewPreview() {
  const params = useSearchParams();
  const theme = params.get("theme");
  const mode = params.get("mode") || "view";
  const hideNav = params.get("hideNav") === "1";
  const hidePanel = params.get("hidePanel") === "1";
  const [ready, setReady] = useState(false);

  const config = useMemo(
    () => (mode === "kr" ? krConfig() : weeklyConfig()),
    [mode],
  );

  useEffect(() => {
    document.documentElement.classList.add("admin-app-root");
    document.body.classList.add("admin-app-root");
    const style = document.createElement("style");
    style.setAttribute("data-reports-shot", "1");
    style.textContent = `
      body > header, #waitlist-host, [data-vaul-drawer-wrapper] > header,
      nextjs-portal, [data-nextjs-toast], [data-next-badge-root] {
        display: none !important;
      }
    `;
    document.head.appendChild(style);
    try {
      if (hideNav) localStorage.setItem(ADMIN_NAV_HIDDEN_KEY, "1");
      else localStorage.removeItem(ADMIN_NAV_HIDDEN_KEY);
      if (hidePanel) localStorage.setItem(ADMIN_REPORT_PANEL_HIDDEN_KEY, "1");
      else localStorage.removeItem(ADMIN_REPORT_PANEL_HIDDEN_KEY);
    } catch {
      /* ignore */
    }

    const original = window.fetch.bind(window);
    window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const url =
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url;
      if (url.includes("/api/admin/analytics/v2/reports/query")) {
        if (mode === "error") {
          return new Response(
            JSON.stringify({ error: "Det gick inte att hämta data just nu. Dina val är kvar." }),
            { status: 500, headers: { "Content-Type": "application/json" } },
          );
        }
        return new Response(JSON.stringify(mockQueryPayload(mode)), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url.includes("/api/admin/analytics/v2/reports")) {
        return new Response(
          JSON.stringify({
            report: { id: "test-report", name: "Trafik per vecka", config },
            warnings:
              mode === "warnings"
                ? [
                    "Dimensionen Kampanj stöds inte längre och togs bort. Spara rapporten för att behålla ändringen.",
                  ]
                : [],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return original(input, init);
    };
    setReady(true);
    return () => {
      window.fetch = original;
      document.documentElement.classList.remove("admin-app-root", "dark");
      document.body.classList.remove("admin-app-root");
      document.querySelector("style[data-reports-shot]")?.remove();
    };
  }, [mode, hideNav, hidePanel, config]);

  useEffect(() => {
    if (theme === "dark") document.documentElement.classList.add("dark");
    else document.documentElement.classList.remove("dark");
  }, [theme]);

  if (mode === "error-only") {
    return (
      <div className={theme === "dark" ? "dark" : undefined}>
        <div className="min-h-screen bg-white p-8 dark:bg-[#0F0F12]">
          <div className="mx-auto max-w-3xl space-y-4">
            <p className="rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-800 inline-flex">
              TEST · MOCK DATA
            </p>
            <ReportQueryError message="Det gick inte att hämta data just nu. Dina val är kvar." onRetry={() => {}} />
            <ReportEmptyState />
            <ReportTruncationBanner truncated totalRows={1240} />
          </div>
        </div>
      </div>
    );
  }

  if (!ready) {
    return <div className="admin-skel h-80 w-full" aria-hidden />;
  }

  if (mode === "admin-home") {
    return (
      <div className={theme === "dark" ? "dark" : undefined}>
        <div className="pointer-events-none fixed right-4 top-3 z-[70]">
          <span className="rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-800">
            TEST · MOCK · admin home (nav hide)
          </span>
        </div>
        <AdminLayoutClient userEmail="test-admin@mock.local">
          <div className="space-y-6">
            <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
              Översikt
            </h1>
            <p className="text-sm text-gray-500 dark:text-zinc-400">
              TEST-mock av /admin med dold vänstermeny (samma shell-toggle som
              rapporterna).
            </p>
            <div className="rounded-xl border border-gray-200 bg-white p-6 dark:border-[#1F1F23] dark:bg-[#0F0F12]">
              <p className="text-sm text-gray-600 dark:text-zinc-300">
                Innehåll fyller bredden mellan toppnav och högerkant när menyn är
                dold.
              </p>
            </div>
          </div>
        </AdminLayoutClient>
      </div>
    );
  }

  return (
    <div className={theme === "dark" ? "dark" : undefined}>
      <div className="pointer-events-none fixed right-4 top-3 z-[70]">
        <span className="rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-800">
          TEST · MOCK DATA · inte live
        </span>
      </div>
      <AdminLayoutClient userEmail="test-admin@mock.local">
        <ReportBuilder
          reportId="test-report"
          initialName={mode === "kr" ? "Köp och ordervärde per månad" : "Trafik per vecka"}
          initialConfig={config}
          initialWarnings={
            mode === "warnings"
              ? [
                  "Dimensionen Kampanj stöds inte längre och togs bort. Spara rapporten för att behålla ändringen.",
                ]
              : []
          }
        />
      </AdminLayoutClient>
    </div>
  );
}
