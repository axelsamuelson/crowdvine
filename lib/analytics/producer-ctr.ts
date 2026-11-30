import { cache } from "react";
import { unstable_cache } from "next/cache";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

/** Shared limit for popular producers and grapes in the shop menu. */
export const POPULAR_MENU_LIMIT = 7;

/** @deprecated Prefer {@link POPULAR_MENU_LIMIT}. */
export const POPULAR_PRODUCER_LIMIT = POPULAR_MENU_LIMIT;

const DEFAULT_LOOKBACK_DAYS = 30;

export type ProducerCtrStats = {
  /** Times the producer appeared on a product list. */
  impressions: number;
  /** Product detail views for that producer. */
  clicks: number;
  /**
   * Distinct visitors (coalesce visitor_id, session_id) on product_viewed.
   * Used as PDP-ranking tie-break after clicks.
   */
  uniqueVisitors: number;
  /** Clicks / impressions. 0 when the producer has no list impressions. */
  ctr: number;
};

/** Per-id PDP ranking inputs shared by producers and grapes. */
export type PdpViewStats = {
  clicks: number;
  uniqueVisitors: number;
};

export function computeProducerCtr(clicks: number, impressions: number): number {
  if (impressions <= 0) return 0;
  return clicks / impressions;
}

function isLikelyBotMetadata(metadata: Record<string, unknown>): boolean {
  return metadata.likely_bot === true || metadata.likely_bot === "true";
}

/**
 * Pure JS aggregation (same rules as analytics_producer_ctr_aggregates).
 * Kept for unit tests / parity checks against the SQL RPC.
 * Skips events tagged likely_bot.
 */
export function aggregateProducerCtr(
  events: Array<{
    event_type: string;
    event_metadata: unknown;
    visitor_id?: string | null;
    session_id?: string | null;
  }>,
): Map<string, ProducerCtrStats> {
  const rows = new Map<
    string,
    { impressions: number; clicks: number; visitorKeys: Set<string> }
  >();

  const ensure = (producerId: string) => {
    let row = rows.get(producerId);
    if (!row) {
      row = { impressions: 0, clicks: 0, visitorKeys: new Set() };
      rows.set(producerId, row);
    }
    return row;
  };

  for (const event of events) {
    const md =
      event.event_metadata && typeof event.event_metadata === "object"
        ? (event.event_metadata as Record<string, unknown>)
        : {};
    if (isLikelyBotMetadata(md)) continue;

    if (event.event_type === "product_viewed") {
      const producerId = md.producerId;
      if (typeof producerId === "string" && producerId.trim()) {
        const row = ensure(producerId.trim());
        row.clicks += 1;
        const visitorKey =
          (typeof event.visitor_id === "string" && event.visitor_id.trim()) ||
          (typeof event.session_id === "string" && event.session_id.trim()) ||
          "";
        if (visitorKey) row.visitorKeys.add(visitorKey);
      }
      continue;
    }

    if (event.event_type === "product_list_viewed") {
      const producerIds = Array.isArray(md.producerIds) ? md.producerIds : [];
      for (const producerId of producerIds) {
        if (typeof producerId === "string" && producerId.trim()) {
          ensure(producerId.trim()).impressions += 1;
        }
      }
    }
  }

  const stats = new Map<string, ProducerCtrStats>();
  for (const [producerId, row] of rows) {
    stats.set(producerId, {
      impressions: row.impressions,
      clicks: row.clicks,
      uniqueVisitors: row.visitorKeys.size,
      ctr: computeProducerCtr(row.clicks, row.impressions),
    });
  }
  return stats;
}

export function producerCtrFromRecord(
  record: Record<string, ProducerCtrStats>,
): Map<string, ProducerCtrStats> {
  return new Map(Object.entries(record));
}

function normalizeProducerCtrRecord(
  raw: unknown,
): Record<string, ProducerCtrStats> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: Record<string, ProducerCtrStats> = {};
  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!value || typeof value !== "object" || Array.isArray(value)) continue;
    const row = value as Record<string, unknown>;
    const impressions = Number(row.impressions) || 0;
    const clicks = Number(row.clicks) || 0;
    const uniqueVisitors = Number(row.uniqueVisitors) || 0;
    out[id] = {
      impressions,
      clicks,
      uniqueVisitors,
      ctr: computeProducerCtr(clicks, impressions),
    };
  }
  return out;
}

/**
 * Rank by PDP views (clicks) desc, then unique visitors, then Swedish title.
 * Items with no stats sort last by title. Callers pass pre-filtered lists.
 */
export function rankByPdpViews<T extends { id: string; title: string }>(
  items: T[],
  viewsById: Map<string, PdpViewStats>,
  limit = POPULAR_MENU_LIMIT,
): T[] {
  return [...items]
    .sort((a, b) => {
      const statsA = viewsById.get(a.id);
      const statsB = viewsById.get(b.id);
      const hasA = Boolean(statsA);
      const hasB = Boolean(statsB);
      if (hasA !== hasB) return hasA ? -1 : 1;

      const clicksA = statsA?.clicks ?? 0;
      const clicksB = statsB?.clicks ?? 0;
      if (clicksB !== clicksA) return clicksB - clicksA;

      const uniqueA = statsA?.uniqueVisitors ?? 0;
      const uniqueB = statsB?.uniqueVisitors ?? 0;
      if (uniqueB !== uniqueA) return uniqueB - uniqueA;

      return a.title.localeCompare(b.title, "sv");
    })
    .slice(0, limit);
}

/**
 * Highest CTR first. Ties break on clicks, then impressions, then title.
 * Kept for legacy callers / tests; menu ranking uses {@link rankByPdpViews}.
 */
export function pickTopCollectionsByCtr<
  T extends { id: string; handle: string; title: string },
>(
  collections: T[],
  statsByProducerId: Map<string, ProducerCtrStats>,
  limit = POPULAR_PRODUCER_LIMIT,
): T[] {
  const producers = collections.filter(
    (collection) => collection.handle !== "wine-boxes",
  );

  return [...producers]
    .sort((a, b) => {
      const statsA = statsByProducerId.get(a.id);
      const statsB = statsByProducerId.get(b.id);
      const ctrA = statsA?.ctr ?? 0;
      const ctrB = statsB?.ctr ?? 0;
      if (ctrB !== ctrA) return ctrB - ctrA;

      const clicksA = statsA?.clicks ?? 0;
      const clicksB = statsB?.clicks ?? 0;
      if (clicksB !== clicksA) return clicksB - clicksA;

      const impressionsA = statsA?.impressions ?? 0;
      const impressionsB = statsB?.impressions ?? 0;
      if (impressionsB !== impressionsA) return impressionsB - impressionsA;

      return a.title.localeCompare(b.title, "sv");
    })
    .slice(0, limit);
}

const PRODUCER_CTR_TIMEOUT_MS = 8_000;

/**
 * Fail-soft on RPC errors and on a hung request. Aborting the socket lets the
 * cache callback settle, so SSG does not wait out a statement that never
 * returns. Popular-producer order then falls back to title sort.
 * Snapshot RPC (migration 318+) keeps the happy path a cheap jsonb read.
 */
async function loadProducerCtrRecord(): Promise<Record<string, ProducerCtrStats>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PRODUCER_CTR_TIMEOUT_MS);
  try {
    const sb = getSupabaseAdmin();
    const { data, error } = await sb
      .rpc("analytics_producer_ctr_aggregates", {
        p_lookback_days: DEFAULT_LOOKBACK_DAYS,
      })
      .abortSignal(controller.signal);

    if (error) {
      console.warn("[producer-ctr]", error.message);
      return {};
    }

    return normalizeProducerCtrRecord(data);
  } catch (error) {
    console.warn("[producer-ctr]", error);
    return {};
  } finally {
    clearTimeout(timer);
  }
}

const getCachedProducerCtrRecord = unstable_cache(
  loadProducerCtrRecord,
  ["producer-ctr-30d-rpc-nobot"],
  { revalidate: 3600 },
);

let producerCtrInflight: Promise<Map<string, ProducerCtrStats>> | null = null;

function loadProducerCtrShared(): Promise<Map<string, ProducerCtrStats>> {
  if (!producerCtrInflight) {
    producerCtrInflight = getCachedProducerCtrRecord()
      .then((record) => producerCtrFromRecord(record))
      .catch((error: unknown) => {
        console.warn("[producer-ctr]", error);
        return new Map();
      })
      .finally(() => {
        producerCtrInflight = null;
      });
  }
  return producerCtrInflight;
}

/** CTR per producer id for the last 30 days. One RPC, shared across pages. */
export const getProducerCtrById = cache(
  async (): Promise<Map<string, ProducerCtrStats>> => loadProducerCtrShared(),
);

export async function pickPopularProducerCollections<
  T extends { id: string; handle: string; title: string },
>(collections: T[], limit = POPULAR_MENU_LIMIT): Promise<T[]> {
  const producers = collections.filter(
    (collection) => collection.handle !== "wine-boxes",
  );
  const stats = await getProducerCtrById();
  const viewsById = new Map<string, PdpViewStats>();
  for (const [id, row] of stats) {
    viewsById.set(id, {
      clicks: row.clicks,
      uniqueVisitors: row.uniqueVisitors,
    });
  }
  return rankByPdpViews(producers, viewsById, limit);
}
