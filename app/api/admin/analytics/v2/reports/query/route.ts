import { NextResponse } from "next/server";
import { getCurrentAdmin } from "@/lib/admin-auth-server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import {
  parseAndValidateReportConfig,
  toRpcConfig,
} from "@/lib/analytics/v2/reports/config";
import {
  processReportQuery,
  type ReportRpcResult,
} from "@/lib/analytics/v2/reports/query";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const admin = await getCurrentAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const bodyUnknown: unknown = await request.json().catch(() => null);
  const body =
    bodyUnknown && typeof bodyUnknown === "object"
      ? (bodyUnknown as Record<string, unknown>)
      : null;

  const parsed = parseAndValidateReportConfig(body?.config ?? body);
  if (!parsed.ok) {
    return NextResponse.json(
      { error: parsed.error, warnings: parsed.warnings },
      { status: 400 },
    );
  }

  const sb = getSupabaseAdmin();
  const { data, error } = await sb.rpc("analytics_reports_rpc", {
    p_config: toRpcConfig(parsed.config),
  });

  if (error) {
    const msg = error.message || "Query failed";
    const isClient =
      msg.includes("unknown") ||
      msg.includes("need") ||
      msg.includes("at most") ||
      msg.includes("duplicate") ||
      msg.includes("invalid");
    return NextResponse.json(
      {
        error: msg,
        hint: isClient
          ? undefined
          : "Run migrations/326_analytics_reports.sql",
        warnings: parsed.warnings,
      },
      { status: isClient ? 400 : 500 },
    );
  }

  const rpc = (data ?? {
    rows: [],
    totals: {},
    status: {
      clean_before_filters: 0,
      clean_after_filters: 0,
      unlinked_purchases: 0,
      refreshed_at: null,
    },
  }) as ReportRpcResult;

  const processed = processReportQuery(rpc, parsed.config);

  return NextResponse.json({
    config: parsed.config,
    columns: processed.columns,
    rows: processed.rows,
    totals: processed.totals,
    chart: processed.chart,
    status: processed.status,
    warnings: parsed.warnings,
  });
}
