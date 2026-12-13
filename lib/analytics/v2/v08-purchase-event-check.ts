/**
 * Analytics V08 / Datakvalitet K12 — "Köp mot reservation_completed".
 *
 * Spec (etapp 2 §6.3 + §8.7 + AC16): compare server purchases
 * (`order_reservations`) to `reservation_completed` events.
 *
 * Counters (same names as Saga verify_stage2 / AC16):
 * - kopplade: purchase with matching reservation_completed
 * - saknar_event: counted purchase without matching event
 * - event_utan_kop: counted event without matching counted purchase
 * - utan_session: counted purchase with missing session_id
 *
 * Exclusion (Lucka 7): both sides drop test / excluded / internal rows so
 * `is_test_purchase` and `admin_metrics_excluded_profiles` cannot create a
 * false "event utan köp". Mirrors `analytics_is_clean_session` /
 * `analytics_sessions_clean` conventions:
 * - COALESCE(is_test_purchase, false) IS NOT TRUE
 * - user_id not in admin_metrics_excluded_profiles
 * - event_metadata.internal !== 'true'
 * - visitor_id not in analytics_internal_visitor_ids (when provided)
 *
 * Analytics floor: 2026-08-07 (callers pass the window).
 */

export type V08PurchaseRow = {
  id: string;
  session_id?: string | null;
  user_id?: string | null;
  is_test_purchase?: boolean | null;
};

export type V08EventRow = {
  id: string;
  session_id?: string | null;
  user_id?: string | null;
  visitor_id?: string | null;
  event_metadata?: Record<string, unknown> | null;
};

export type V08Counters = {
  kopplade: number;
  saknar_event: number;
  event_utan_kop: number;
  utan_session: number;
};

export type V08ExclusionContext = {
  /** profile_id values from admin_metrics_excluded_profiles */
  excludedProfileIds?: ReadonlySet<string> | ReadonlyArray<string>;
  /** visitor_id values from analytics_internal_visitor_ids */
  internalVisitorIds?: ReadonlySet<string> | ReadonlyArray<string>;
  /**
   * All reservations in scope (including test/excluded) so events can be
   * classified via their linked reservation's is_test_purchase / user_id.
   * Defaults to `purchases` when omitted.
   */
  allReservations?: ReadonlyArray<V08PurchaseRow>;
};

function asSet(
  value: ReadonlySet<string> | ReadonlyArray<string> | undefined,
): Set<string> {
  if (!value) return new Set();
  return value instanceof Set ? value : new Set(value);
}

function metaString(
  meta: Record<string, unknown> | null | undefined,
  key: string,
): string | null {
  if (!meta) return null;
  const v = meta[key];
  if (typeof v === "string" && v.trim()) return v.trim();
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  return null;
}

/** reservation_id from event_metadata (snake or camel). */
export function reservationIdFromEventMetadata(
  meta: Record<string, unknown> | null | undefined,
): string | null {
  return (
    metaString(meta, "reservation_id") ?? metaString(meta, "reservationId")
  );
}

export function isInternalEventMetadata(
  meta: Record<string, unknown> | null | undefined,
): boolean {
  if (!meta) return false;
  const raw = meta.internal;
  if (raw === true) return true;
  if (typeof raw === "string") return raw.trim().toLowerCase() === "true";
  return false;
}

export function isExcludedPurchase(
  purchase: V08PurchaseRow,
  excludedProfileIds: ReadonlySet<string>,
): boolean {
  if (purchase.is_test_purchase === true) return true;
  if (purchase.user_id && excludedProfileIds.has(purchase.user_id)) return true;
  return false;
}

export function isExcludedReservationCompletedEvent(
  event: V08EventRow,
  opts: {
    excludedProfileIds: ReadonlySet<string>;
    internalVisitorIds: ReadonlySet<string>;
    reservationById: ReadonlyMap<string, V08PurchaseRow>;
  },
): boolean {
  if (isInternalEventMetadata(event.event_metadata)) return true;
  if (event.user_id && opts.excludedProfileIds.has(event.user_id)) return true;
  if (event.visitor_id && opts.internalVisitorIds.has(event.visitor_id)) {
    return true;
  }
  const rid = reservationIdFromEventMetadata(event.event_metadata);
  if (rid) {
    const linked = opts.reservationById.get(rid);
    if (linked && isExcludedPurchase(linked, opts.excludedProfileIds)) {
      return true;
    }
  }
  return false;
}

function hasSessionId(sessionId: string | null | undefined): boolean {
  return typeof sessionId === "string" && sessionId.trim().length > 0;
}

/**
 * Pure aggregate V08. Pass every reservation that events might reference in
 * `allReservations` (or reuse `purchases` if the list already includes tests).
 */
export function computeV08PurchaseEventCheck(
  purchases: ReadonlyArray<V08PurchaseRow>,
  events: ReadonlyArray<V08EventRow>,
  ctx: V08ExclusionContext = {},
): V08Counters {
  const excludedProfileIds = asSet(ctx.excludedProfileIds);
  const internalVisitorIds = asSet(ctx.internalVisitorIds);
  const reservationPool = ctx.allReservations ?? purchases;
  const reservationById = new Map(
    reservationPool.map((r) => [r.id, r] as const),
  );

  const countedPurchases = purchases.filter(
    (p) => !isExcludedPurchase(p, excludedProfileIds),
  );
  const countedPurchaseIds = new Set(countedPurchases.map((p) => p.id));

  const countedEvents = events.filter(
    (e) =>
      !isExcludedReservationCompletedEvent(e, {
        excludedProfileIds,
        internalVisitorIds,
        reservationById,
      }),
  );

  let kopplade = 0;
  let saknar_event = 0;
  let utan_session = 0;

  for (const p of countedPurchases) {
    if (!hasSessionId(p.session_id)) utan_session += 1;
    const matched = countedEvents.some((e) => {
      const rid = reservationIdFromEventMetadata(e.event_metadata);
      return rid != null && rid === p.id;
    });
    if (matched) kopplade += 1;
    else saknar_event += 1;
  }

  let event_utan_kop = 0;
  for (const e of countedEvents) {
    const rid = reservationIdFromEventMetadata(e.event_metadata);
    if (!rid || !countedPurchaseIds.has(rid)) {
      event_utan_kop += 1;
    }
  }

  return { kopplade, saknar_event, event_utan_kop, utan_session };
}
