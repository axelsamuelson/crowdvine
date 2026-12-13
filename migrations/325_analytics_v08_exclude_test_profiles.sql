-- Analytics V08 / Datakvalitet K12: Köp mot reservation_completed.
-- Lucka 7: exclude test purchases, excluded profiles, internal-tagged events,
-- and internal visitors from BOTH sides so they never inflate event_utan_kop.
--
-- Additive only. No UPDATE of historical order_reservations rows.
-- Prefix 325_: reserve 324_ for PR #378 (landing_path /).
-- Apply in TEST first. Do NOT run against prod without Axel's OK.

CREATE OR REPLACE FUNCTION public.analytics_v08_purchase_event_check(
  p_from timestamptz DEFAULT TIMESTAMPTZ '2026-08-07 00:00:00+00',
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
  -- Full reservation pool in window (incl. test/excluded) for event classification.
  reservations_all AS (
    SELECT
      o.id,
      o.session_id,
      o.user_id,
      COALESCE(o.is_test_purchase, false) AS is_test_purchase
    FROM order_reservations o
    WHERE o.created_at >= p_from
      AND o.created_at < p_to
  ),
  -- §6.3 "slutfört köp": drop test + excluded profiles.
  purchases AS (
    SELECT r.*
    FROM reservations_all r
    WHERE r.is_test_purchase IS NOT TRUE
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
  -- Symmetric event filter (Lucka 7): never count excluded/test/internal as
  -- "event utan köp" when the matching purchase was already dropped.
  events AS (
    SELECT er.*
    FROM events_raw er
    LEFT JOIN reservations_all r
      ON r.id::text = er.reservation_id
    WHERE COALESCE(er.event_metadata->>'internal', '') IS DISTINCT FROM 'true'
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
      AND COALESCE(r.is_test_purchase, false) IS NOT TRUE
      AND (
        r.user_id IS NULL
        OR r.user_id NOT IN (SELECT profile_id FROM excluded_profiles)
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
      SELECT COUNT(*)::bigint
      FROM events e
      WHERE e.reservation_id IS NULL
         OR e.reservation_id NOT IN (SELECT id::text FROM purchases)
    ) AS event_utan_kop,
    (
      SELECT COUNT(*)::bigint
      FROM purchases p
      WHERE p.session_id IS NULL OR btrim(p.session_id) = ''
    ) AS utan_session;
$$;

COMMENT ON FUNCTION public.analytics_v08_purchase_event_check(timestamptz, timestamptz) IS
  'V08/K12: kopplade/saknar_event/event_utan_kop/utan_session. Excludes is_test_purchase, admin_metrics_excluded_profiles, event_metadata.internal, and analytics_internal_visitor_ids on both purchase and reservation_completed sides (Lucka 7).';

REVOKE ALL ON FUNCTION public.analytics_v08_purchase_event_check(timestamptz, timestamptz)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.analytics_v08_purchase_event_check(timestamptz, timestamptz)
  TO service_role;
