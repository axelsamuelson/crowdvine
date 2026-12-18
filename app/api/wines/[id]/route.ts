import { NextRequest, NextResponse } from "next/server";
import { requireCatalogApiAuth } from "@/lib/catalog-api-auth";
import {
  buildWinePatch,
  InvalidWineRegionError,
  WINE_DB_SELECT,
  wineRowToApi,
} from "@/lib/catalog-mappers";
import type { WineLocale } from "@/lib/i18n/wine-locale";
import {
  isCatalogCertification,
  isCatalogWineColor,
  isCatalogWineType,
  isUuid,
} from "@/lib/catalog-types";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { b2bCommercialDbPatch } from "@/lib/b2b/wine-price";
import { applyCostBasedRetailPricing } from "@/lib/wine-retail-pricing";
import {
  InvalidSourcingStatusError,
  WineNotSourceableError,
  readSourcingStatus,
  sourcingPublishResult,
} from "@/lib/sourcing-status";

function parseWineId(raw: string | undefined): string | null {
  const id = raw?.trim();
  if (!id || !isUuid(id)) return null;
  return id;
}

function wineDeleteConfirmed(
  request: NextRequest,
  body?: Record<string, unknown>,
): boolean {
  const { searchParams } = new URL(request.url);
  const q = searchParams.get("confirm");
  if (q === "true" || q === "1") return true;
  return body?.confirm === true;
}

/**
 * GET /api/wines/:id
 * PATCH /api/wines/:id
 * DELETE /api/wines/:id — requires confirm=true (query or JSON body).
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const denied = requireCatalogApiAuth(request);
  if (denied) return denied;

  const { id: raw } = await params;
  const id = parseWineId(raw);
  if (!id) {
    return NextResponse.json({ error: "Invalid wine id" }, { status: 400 });
  }

  try {
    const sb = getSupabaseAdmin();
    const { data, error } = await sb
      .from("wines")
      .select(WINE_DB_SELECT)
      .eq("id", id)
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    if (!data) {
      return NextResponse.json({ error: "Wine not found" }, { status: 404 });
    }

    return NextResponse.json({ wine: wineRowToApi(data) });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Unknown error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const denied = requireCatalogApiAuth(request);
  if (denied) return denied;

  const { id: raw } = await params;
  const id = parseWineId(raw);
  if (!id) {
    return NextResponse.json({ error: "Invalid wine id" }, { status: 400 });
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;

    const sb = getSupabaseAdmin();

    const { data: existing } = await sb
      .from("wines")
      .select(
        "summary, description, tasting_notes, ageing, winemaker_notes, food_pairing, awards, soil_type, additives, cost_amount, cost_currency, margin_percentage, price_includes_vat, alcohol_tax_cents, exchange_rate, base_price_cents, sourcing_status",
      )
      .eq("id", id)
      .single();

    const locale = (request.headers.get("x-pact-locale") ?? "sv") as WineLocale;
    const patch = buildWinePatch(body, locale, existing ?? undefined);
    if (body.is_published === true) {
      const status = readSourcingStatus(
        patch.sourcing_status ??
          (existing as { sourcing_status?: unknown } | null)?.sourcing_status ??
          "available",
      );
      sourcingPublishResult(true, status);
    }

    const hasB2bPatch =
      typeof body.b2b_price_sek === "number" ||
      typeof body.b2b_margin_percentage === "number";
    if (Object.keys(patch).length === 0 && !hasB2bPatch) {
      return NextResponse.json(
        { error: "No valid fields to update" },
        { status: 400 },
      );
    }

    const pricedPatch = await applyCostBasedRetailPricing(
      patch,
      existing ?? undefined,
      {
        origin: request.headers.get("origin") ?? undefined,
        costWasUpdated: body.import_price_eur !== undefined,
      },
    );

    if (
      body.farming !== undefined &&
      body.farming !== null &&
      !isCatalogCertification(body.farming)
    ) {
      return NextResponse.json({ error: "Invalid farming value" }, { status: 400 });
    }
    if (body.type !== undefined && !isCatalogWineType(body.type)) {
      return NextResponse.json({ error: "Invalid type value" }, { status: 400 });
    }
    if (
      body.color !== undefined &&
      body.color !== null &&
      !isCatalogWineColor(body.color)
    ) {
      return NextResponse.json({ error: "Invalid color value" }, { status: 400 });
    }

    if (typeof patch.producer_id === "string") {
      const { data: producer, error: producerErr } = await sb
        .from("producers")
        .select("id")
        .eq("id", patch.producer_id)
        .eq("status", "active")
        .maybeSingle();

      if (producerErr) {
        return NextResponse.json({ error: producerErr.message }, { status: 500 });
      }
      if (!producer) {
        return NextResponse.json(
          { error: "producer_id does not exist" },
          { status: 400 },
        );
      }
    }

    if (
      typeof body.b2b_price_sek === "number" ||
      typeof body.b2b_margin_percentage === "number"
    ) {
      const commercial = await b2bCommercialDbPatch(sb, id, {
        ...(typeof body.b2b_price_sek === "number"
          ? { b2b_price_sek: body.b2b_price_sek }
          : {}),
        ...(typeof body.b2b_margin_percentage === "number"
          ? { b2b_margin_percentage: body.b2b_margin_percentage }
          : {}),
      });
      Object.assign(pricedPatch, commercial);
    }

    pricedPatch.updated_at = new Date().toISOString();

    const { data, error } = await sb
      .from("wines")
      .update(pricedPatch)
      .eq("id", id)
      .select(WINE_DB_SELECT)
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    if (!data) {
      return NextResponse.json({ error: "Wine not found" }, { status: 404 });
    }

    const warning =
      body.is_published === true
        ? sourcingPublishResult(
            true,
            readSourcingStatus(
              data.sourcing_status ??
                patch.sourcing_status ??
                (existing as { sourcing_status?: unknown } | null)
                  ?.sourcing_status ??
                "available",
            ),
          ).warning
        : undefined;

    return NextResponse.json({
      wine: wineRowToApi(data),
      ...(warning ? { warning } : {}),
    });
  } catch (e: unknown) {
    if (e instanceof WineNotSourceableError) {
      return NextResponse.json({ error: e.message }, { status: 409 });
    }
    if (
      e instanceof InvalidWineRegionError ||
      e instanceof InvalidSourcingStatusError
    ) {
      return NextResponse.json({ error: e.message }, { status: 400 });
    }
    const msg = e instanceof Error ? e.message : "Unknown error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const denied = requireCatalogApiAuth(request);
  if (denied) return denied;

  const { id: raw } = await params;
  const id = parseWineId(raw);
  if (!id) {
    return NextResponse.json({ error: "Invalid wine id" }, { status: 400 });
  }

  let body: Record<string, unknown> | undefined;
  try {
    const text = await request.text();
    if (text.trim()) {
      body = JSON.parse(text) as Record<string, unknown>;
    }
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!wineDeleteConfirmed(request, body)) {
    return NextResponse.json(
      {
        error:
          'Deletion not confirmed. Pass confirm=true as a query parameter or { "confirm": true } in the request body.',
      },
      { status: 400 },
    );
  }

  try {
    const sb = getSupabaseAdmin();
    const { data, error } = await sb
      .from("wines")
      .delete()
      .eq("id", id)
      .select("id")
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    if (!data) {
      return NextResponse.json({ error: "Wine not found" }, { status: 404 });
    }

    return NextResponse.json({ ok: true, id: data.id });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Unknown error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
