import { NextRequest, NextResponse } from "next/server";
import { getCurrentAdmin } from "@/lib/admin-auth-server";
import {
  parseAnalyticsV2Filters,
  previousPeriod,
} from "@/lib/analytics/v2/filters";
import {
  applyCleanFactsFilters,
  fetchAnnotations,
  fetchRollupTotals,
  fetchSessionFunnel,
  fetchStatusLine,
  fetchTimeSeries,
} from "@/lib/analytics/v2/queries";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

export const dynamic = "force-dynamic";

function shiftMonthRange(from: string, to: string): { from: string; to: string } {
  const shift = (key: string) => {
    const [y, m, d] = key.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    dt.setUTCMonth(dt.getUTCMonth() - 1);
    return dt.toISOString().slice(0, 10);
  };
  return { from: shift(from), to: shift(to) };
}

export async function GET(request: NextRequest) {
  const admin = await getCurrentAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const filters = parseAnalyticsV2Filters(request.nextUrl.searchParams);
  const prevRange =
    filters.compare === "none"
      ? null
      : filters.compare === "mom"
        ? shiftMonthRange(filters.from, filters.to)
        : previousPeriod(filters.from, filters.to);
  const prevFilters = prevRange ? { ...filters, ...prevRange } : null;

  const [status, funnel, series, annotationsResult, previousSeries] =
    await Promise.all([
      fetchStatusLine(filters),
      fetchSessionFunnel(filters),
      fetchTimeSeries(filters),
      fetchAnnotations(filters.from, filters.to),
      filters.compare === "previous" && prevFilters
        ? fetchTimeSeries(prevFilters)
        : Promise.resolve(null),
    ]);

  let previousTotals = null as Awaited<
    ReturnType<typeof fetchRollupTotals>
  > | null;
  let previousPlpOrPdp: number | null = null;
  if (prevFilters) {
    previousTotals = await fetchRollupTotals(prevFilters);
  }

  const sb = getSupabaseAdmin();
  const fulfillmentMap = new Map<string, { count: number; valueSek: number }>();
  for (let from = 0; from < 10_000; from += 1000) {
    const { data: fulfillmentRows } = await applyCleanFactsFilters(
      sb
        .from("analytics_session_facts")
        .select("fulfillment_channel, purchase_value_sek"),
      filters,
    )
      .eq("purchased", true)
      .range(from, from + 999);
    const batch = fulfillmentRows ?? [];
    for (const row of batch) {
      // Empty fulfillment without pallet → unknown (not shared_pallet)
      const key = (row.fulfillment_channel as string) || "unknown";
      const cur = fulfillmentMap.get(key) || { count: 0, valueSek: 0 };
      cur.count += 1;
      cur.valueSek += Number(row.purchase_value_sek || 0);
      fulfillmentMap.set(key, cur);
    }
    if (batch.length < 1000) break;
  }

  // Sessions that reached PLP or PDP (union via facts count)
  const { count: plpOrPdp } = await applyCleanFactsFilters(
    sb.from("analytics_session_facts").select("session_id", {
      count: "exact",
      head: true,
    }),
    filters,
  ).or("reached_plp.eq.true,reached_pdp.eq.true");

  if (previousTotals && prevFilters) {
    const { count } = await applyCleanFactsFilters(
      sb.from("analytics_session_facts").select("session_id", {
        count: "exact",
        head: true,
      }),
      prevFilters,
    ).or("reached_plp.eq.true,reached_pdp.eq.true");
    previousPlpOrPdp = count ?? Math.max(previousTotals.plp, previousTotals.pdp);
  }

  return NextResponse.json({
    status,
    current: {
      ...funnel.totals,
      plpOrPdp: plpOrPdp ?? Math.max(funnel.totals.plp, funnel.totals.pdp),
    },
    previous: previousTotals
      ? { ...previousTotals, plpOrPdp: previousPlpOrPdp }
      : null,
    funnel: funnel.steps,
    series,
    previousSeries,
    fulfillment: [...fulfillmentMap.entries()].map(([channel, v]) => ({
      channel,
      ...v,
    })),
    annotations: annotationsResult.annotations.slice(0, 8).map((a) => ({
      id: a.id,
      date: String(a.date).slice(0, 10),
      label: a.label,
      category: a.category,
    })),
    chartAnnotations: annotationsResult.annotations.map((a) => ({
      id: a.id,
      date: String(a.date).slice(0, 10),
      label: a.label,
      category: a.category,
      url: a.url ?? null,
    })),
    annotationsError: annotationsResult.error,
    purchaseLinkApproximate: true as const,
  });
}
