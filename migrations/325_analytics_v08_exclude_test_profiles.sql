-- Analytics V08 / Datakvalitet K12: Köp mot reservation_completed.
-- Lucka 7: exclude test/excluded purchases from inflating event_utan_kop,
-- without creating false saknar_event when a counted purchase's event carries
-- internal/excluded flags.
--
-- Rules (Saga review):
-- 1. Drop event if linked reservation is test/excluded.
-- 2. If event belongs to a counted purchase, keep it (ignore event-own flags).
-- 3. Apply event-own flags only when NOT linked to a counted purchase.
-- 4. Look up linked reservations WITHOUT the p_from..p_to window; keep the
--    window on counted purchases and on events.
--
-- Additive only. No UPDATE of historical order_reservations rows.
-- Prefix 325_: reserve 324_ for PR #378 (landing_path /).
-- Apply in TEST first. Do NOT run against prod without Axel's OK.

CREATE OR REPLACE FUNCTION public.analytics_v08_purchase_event_check(
  p_from timestamptz DEFAULT ('2026-08-07 00:00:00 Europe/Stockholm'::timestamptz),
  p_to timestamptz DEFAULT now()
)
RETURNS TABLE (
  kopplade bigint,
  saknar_event bigint,
  event_utan_kop bigint,
  utan_session bigint
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH excluded_profiles AS (
    SELECT e.profile_id
    FROM admin_metrics_excluded_profiles e
  ),
  -- Lookup pool: NO time window (classification of in-window events).
  reservations_lookup AS (
    SELECT
      o.id,
      o.session_id,
      o.user_id,
      o.created_at,
      COALESCE(o.is_test_purchase, false) AS is_test_purchase
    FROM order_reservations o
  ),
  -- §6.3 "slutfört köp": time window + drop test + excluded profiles.
  purchases AS (
    SELECT
      r.id,
      r.session_id,
      r.user_id,
      r.is_test_purchase
    FROM reservations_lookup r
    WHERE r.created_at >= p_from
      AND r.created_at < p_to
      AND r.is_test_purchase IS NOT TRUE
      AND (
        r.user_id IS NULL
        OR r.user_id NOT IN (SELECT profile_id FROM excluded_profiles)
      )
  ),
  events_raw AS (
    SELECT
      ue.id,
      ue.session_id,
      ue.user_id,
      ue.visitor_id,
      ue.event_metadata,
      COALESCE(
        NULLIF(btrim(ue.event_metadata->>'reservation_id'), ''),
        NULLIF(btrim(ue.event_metadata->>'reservationId'), '')
      ) AS reservation_id
    FROM user_events ue
    WHERE ue.event_type = 'reservation_completed'
      AND ue.created_at >= p_from
      AND ue.created_at < p_to
  ),
  events AS (
    SELECT er.*
    FROM events_raw er
    LEFT JOIN reservations_lookup r
      ON r.id::text = er.reservation_id
    WHERE
      -- (1) Drop if linked reservation is test/excluded (any created_at).
      NOT (
        r.id IS NOT NULL
        AND (
          r.is_test_purchase IS TRUE
          OR (
            r.user_id IS NOT NULL
            AND r.user_id IN (SELECT profile_id FROM excluded_profiles)
          )
        )
      )
      AND (
        -- (2) Keep if linked to a counted purchase (ignore event-own flags).
        EXISTS (
          SELECT 1 FROM purchases p WHERE p.id::text = er.reservation_id
        )
        OR (
          -- (3) Else apply event-own flags only.
          lower(COALESCE(er.event_metadata->>'internal', '')) <> 'true'
          AND (
            er.user_id IS NULL
            OR er.user_id NOT IN (SELECT profile_id FROM excluded_profiles)
          )
          AND (
            er.visitor_id IS NULL
            OR NOT EXISTS (
              SELECT 1
              FROM analytics_internal_visitor_ids iv
              WHERE iv.visitor_id = er.visitor_id
            )
          )
        )
      )
  ),
  linked_purchases AS (
    SELECT DISTINCT p.id
    FROM purchases p
    INNER JOIN events e ON e.reservation_id = p.id::text
  )
  SELECT
    (SELECT COUNT(*)::bigint FROM linked_purchases) AS kopplade,
    (
      SELECT COUNT(*)::bigint
      FROM purchases p
      WHERE p.id NOT IN (SELECT id FROM linked_purchases)
    ) AS saknar_event,
    (
      (
        SELECT COUNT(DISTINCT e.reservation_id)::bigint
        FROM events e
        WHERE e.reservation_id IS NOT NULL
          AND e.reservation_id NOT IN (SELECT id::text FROM purchases)
      )
      +
      (
        SELECT COUNT(*)::bigint
        FROM events e
        WHERE e.reservation_id IS NULL
      )
    ) AS event_utan_kop,
    (
      SELECT COUNT(*)::bigint
      FROM purchases p
      WHERE p.session_id IS NULL OR btrim(p.session_id) = ''
    ) AS utan_session;
$$;

COMMENT ON FUNCTION public.analytics_v08_purchase_event_check(timestamptz, timestamptz) IS
  'V08/K12: kopplade/saknar_event/event_utan_kop/utan_session. Drops test/excluded linked reservations; keeps events for counted purchases even with event-own internal/excluded flags; applies event-own flags only for unlinked orphans; looks up reservations without the time window (Lucka 7).';

REVOKE ALL ON FUNCTION public.analytics_v08_purchase_event_check(timestamptz, timestamptz)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.analytics_v08_purchase_event_check(timestamptz, timestamptz)
  TO service_role;
