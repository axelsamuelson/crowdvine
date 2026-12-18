import { NextResponse } from "next/server";
import { getCurrentAdmin } from "@/lib/admin-auth-server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import {
  parseReportConfigStrict,
  parseSavedReportConfig,
  type ReportConfig,
} from "@/lib/analytics/v2/reports/config";

export const dynamic = "force-dynamic";

export type SavedReportListItem = {
  id: string;
  name: string;
  config: ReportConfig;
  config_version: number;
  created_by: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
  warnings: string[];
};

export async function GET() {
  const admin = await getCurrentAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const sb = getSupabaseAdmin();
  const { data, error } = await sb
    .from("analytics_saved_reports")
    .select(
      "id, name, config, config_version, created_by, updated_by, created_at, updated_at",
    )
    .order("updated_at", { ascending: false })
    .limit(200);

  if (error) {
    return NextResponse.json(
      {
        error: error.message,
        hint: "Run migrations/326_analytics_reports.sql",
      },
      { status: 500 },
    );
  }

  const reports: SavedReportListItem[] = (data ?? []).map((row) => {
    const parsed = parseSavedReportConfig(row.config);
    return {
      id: row.id as string,
      name: row.name as string,
      config: parsed.ok
        ? parsed.config
        : (row.config as ReportConfig),
      config_version: row.config_version as number,
      created_by: (row.created_by as string | null) ?? null,
      updated_by: (row.updated_by as string | null) ?? null,
      created_at: row.created_at as string,
      updated_at: row.updated_at as string,
      warnings: parsed.ok ? parsed.warnings : [parsed.error, ...parsed.warnings],
    };
  });

  return NextResponse.json({ reports });
}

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

  const nameRaw = typeof body?.name === "string" ? body.name.trim() : "";
  if (!nameRaw || nameRaw.length > 120) {
    return NextResponse.json(
      { error: "name must be 1–120 characters" },
      { status: 400 },
    );
  }

  const parsed = parseReportConfigStrict(body?.config);
  if (!parsed.ok) {
    return NextResponse.json(
      { error: parsed.error, warnings: parsed.warnings },
      { status: 400 },
    );
  }

  const sb = getSupabaseAdmin();
  const { data, error } = await sb
    .from("analytics_saved_reports")
    .insert({
      name: nameRaw,
      config: parsed.config,
      config_version: 1,
      created_by: admin.id,
      updated_by: admin.id,
    })
    .select(
      "id, name, config, config_version, created_by, updated_by, created_at, updated_at",
    )
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    report: data,
    warnings: parsed.warnings,
  });
}
