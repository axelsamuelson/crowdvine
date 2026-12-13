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
 *   (deduped per reservation_id when non-null)
 * - utan_session: counted purchase with missing session_id
 *
 * Exclusion (Lucka 7, Saga review):
 * - Drop the event if its linked reservation is test/excluded.
 * - If it belongs to a counted purchase, keep it (ignore the event's own
 *   internal / excluded-user / internal-visitor flags).
 * - Apply the event's own flags only when it is NOT linked to a counted
 *   purchase.
 * - Look up linked reservations without the analysis time window (so a
 *   test/excluded purchase just before p_from still suppresses an in-window
 *   event). Keep p_from..p_to on counted purchases and on events.
 *
 * Analytics floor: 2026-08-07 Europe/Stockholm (callers pass the window).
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
   * Reservation lookup pool WITHOUT the analysis time window (including
   * test/excluded and just-before-window rows) so events can be classified
   * via their linked reservation. Defaults to `purchases` when omitted.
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

/**
 * Whether a reservation_completed event should be dropped from V08 counting.
 *
 * Order:
 * 1. Drop if linked reservation is test/excluded.
 * 2. Keep if linked to a counted purchase (ignore event-own flags).
 * 3. Otherwise apply event-own flags (internal / excluded user / internal visitor).
 */
export function isExcludedReservationCompletedEvent(
  event: V08EventRow,
  opts: {
    excludedProfileIds: ReadonlySet<string>;
    internalVisitorIds: ReadonlySet<string>;
    reservationById: ReadonlyMap<string, V08PurchaseRow>;
    countedPurchaseIds: ReadonlySet<string>;
  },
): boolean {
  const rid = reservationIdFromEventMetadata(event.event_metadata);
  if (rid) {
    const linked = opts.reservationById.get(rid);
    if (linked && isExcludedPurchase(linked, opts.excludedProfileIds)) {
      return true;
    }
    if (opts.countedPurchaseIds.has(rid)) {
      return false;
    }
  }

  if (isInternalEventMetadata(event.event_metadata)) return true;
  if (event.user_id && opts.excludedProfileIds.has(event.user_id)) return true;
  if (event.visitor_id && opts.internalVisitorIds.has(event.visitor_id)) {
    return true;
  }
  return false;
}

function hasSessionId(sessionId: string | null | undefined): boolean {
  return typeof sessionId === "string" && sessionId.trim().length > 0;
}

/**
 * Pure aggregate V08. Pass every reservation that events might reference in
 * `allReservations` without the analysis time window (or reuse `purchases`
 * if the list already includes out-of-window / test rows).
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
        countedPurchaseIds,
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

  // Dedupe event_utan_kop per reservation_id when non-null; null-id events
  // each count once.
  const orphanReservationIds = new Set<string>();
  let orphanNullRid = 0;
  for (const e of countedEvents) {
    const rid = reservationIdFromEventMetadata(e.event_metadata);
    if (rid && countedPurchaseIds.has(rid)) continue;
    if (!rid) orphanNullRid += 1;
    else orphanReservationIds.add(rid);
  }
  const event_utan_kop = orphanReservationIds.size + orphanNullRid;

  return { kopplade, saknar_event, event_utan_kop, utan_session };
}
