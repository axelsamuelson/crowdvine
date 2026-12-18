"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { ReportBuilder } from "../report-builder";
import { ReportsShell } from "../reports-shell";
import { getStandardReportTemplate } from "@/lib/analytics/v2/reports/templates";

function NewReportInner() {
  const params = useSearchParams();
  const slug = params.get("template");
  const template = slug ? getStandardReportTemplate(slug) : undefined;
  return (
    <ReportBuilder
      initialName={template?.name}
      initialConfig={template?.config}
    />
  );
}

export default function NewReportPage() {
  return (
    <Suspense
      fallback={
        <ReportsShell title="Ny rapport" subtitle="Laddar…">
          <div className="admin-skel h-64 w-full rounded-xl" aria-hidden />
        </ReportsShell>
      }
    >
      <NewReportInner />
    </Suspense>
  );
}
