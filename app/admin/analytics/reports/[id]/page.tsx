"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ReportBuilder } from "../report-builder";
import { ReportsShell } from "../reports-shell";
import type { ReportConfig } from "@/lib/analytics/v2/reports/config";

export default function SavedReportPage() {
  const params = useParams();
  const id = typeof params.id === "string" ? params.id : "";
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<{
    id: string;
    name: string;
    config: ReportConfig;
    warnings: string[];
  } | null>(null);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/admin/analytics/v2/reports/${id}`);
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Hittades inte");
        if (cancelled) return;
        setReport({
          id: json.report.id,
          name: json.report.name,
          config: json.report.config,
          warnings: json.warnings ?? [],
        });
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "Fel");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (loading) {
    return (
      <ReportsShell title="Rapport" subtitle="Laddar…">
        <div className="admin-skel h-64 w-full rounded-xl" aria-hidden />
      </ReportsShell>
    );
  }

  if (error || !report) {
    return (
      <ReportsShell title="Rapport" subtitle="Kunde inte öppna rapporten">
        <p className="text-sm text-red-600 dark:text-red-400">
          {error ?? "Hittades inte"}
        </p>
        <Link
          href="/admin/analytics/reports"
          className="text-sm text-gray-700 underline dark:text-gray-300"
        >
          Tillbaka till rapporter
        </Link>
      </ReportsShell>
    );
  }

  return (
    <ReportBuilder
      reportId={report.id}
      initialName={report.name}
      initialConfig={report.config}
      initialWarnings={report.warnings}
    />
  );
}
