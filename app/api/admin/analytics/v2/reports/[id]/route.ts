import { NextResponse } from "next/server";
import { getCurrentAdmin } from "@/lib/admin-auth-server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import {
  parseReportConfigStrict,
  parseSavedReportConfig,
} from "@/lib/analytics/v2/reports/config";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const admin = await getCurrentAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const sb = getSupabaseAdmin();
  const { data, error } = await sb
    .from("analytics_saved_reports")
    .select(
      "id, name, config, config_version, created_by, updated_by, created_at, updated_at",
    )
    .eq("id", id)
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  if (!data) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const parsed = parseSavedReportConfig(data.config);
  return NextResponse.json({
    report: {
      ...data,
      config: parsed.ok ? parsed.config : data.config,
    },
    warnings: parsed.ok
      ? parsed.warnings
      : [parsed.error, ...parsed.warnings],
  });
}

export async function PATCH(request: Request, context: RouteContext) {
  const admin = await getCurrentAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const bodyUnknown: unknown = await request.json().catch(() => null);
  const body =
    bodyUnknown && typeof bodyUnknown === "object"
      ? (bodyUnknown as Record<string, unknown>)
      : null;

  const patch: Record<string, unknown> = {
    updated_by: admin.id,
    updated_at: new Date().toISOString(),
  };
  const warnings: string[] = [];

  if (typeof body?.name === "string") {
    const name = body.name.trim();
    if (!name || name.length > 120) {
      return NextResponse.json(
        { error: "name must be 1–120 characters" },
        { status: 400 },
      );
    }
    patch.name = name;
  }

  if (body?.config !== undefined) {
    const parsed = parseReportConfigStrict(body.config);
    if (!parsed.ok) {
      return NextResponse.json(
        { error: parsed.error, warnings: parsed.warnings },
        { status: 400 },
      );
    }
    patch.config = parsed.config;
    warnings.push(...parsed.warnings);
  }

  if (patch.name === undefined && patch.config === undefined) {
    return NextResponse.json(
      { error: "Provide name and/or config" },
      { status: 400 },
    );
  }

  const sb = getSupabaseAdmin();
  const { data, error } = await sb
    .from("analytics_saved_reports")
    .update(patch)
    .eq("id", id)
    .select(
      "id, name, config, config_version, created_by, updated_by, created_at, updated_at",
    )
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  if (!data) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  return NextResponse.json({ report: data, warnings });
}

export async function DELETE(_request: Request, context: RouteContext) {
  const admin = await getCurrentAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const sb = getSupabaseAdmin();
  const { data, error } = await sb
    .from("analytics_saved_reports")
    .delete()
    .eq("id", id)
    .select("id")
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  if (!data) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  return NextResponse.json({ ok: true, id: data.id });
}
