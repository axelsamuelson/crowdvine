-- Migration 320: Exclude likely_bot from shop view snapshots; add uniqueVisitors.
-- Apply to TEST (msdfjrrokcmjifetuwgc) only. Do NOT run against prod from agents.
--
-- Updates analytics_refresh_shop_view_aggregates (from 318):
--   1. coalesce(event_metadata->>'likely_bot','false') <> 'true'
--   2. uniqueVisitors = count(distinct coalesce(visitor_id, session_id))
--      on product_viewed (producer clicks / product PDP) and product_list_viewed
--      (producer impressions / product PLP — still counted as impressions too).
-- Bump Next.js cache keys that read these RPCs (producer-ctr-30d-rpc-nobot).

CREATE OR REPLACE FUNCTION public.analytics_refresh_shop_view_aggregates(
  p_lookback_days integer DEFAULT 30
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_days integer := GREATEST(COALESCE(p_lookback_days, 30), 1);
  v_producer jsonb;
  v_product jsonb;
BEGIN
  WITH filtered AS (
    SELECT
      e.event_type,
      e.event_metadata,
      e.visitor_id,
      e.session_id
    FROM public.user_events e
    WHERE e.event_type IN ('product_list_viewed', 'product_viewed')
      AND e.created_at >= (now() - make_interval(days => v_days))
      AND coalesce(e.event_metadata->>'likely_bot', 'false') <> 'true'
      AND (
        e.user_id IS NULL
        OR NOT EXISTS (
          SELECT 1
          FROM public.admin_metrics_excluded_profiles ex
          WHERE ex.profile_id = e.user_id
        )
      )
  ),
  clicks AS (
    SELECT
      trim(both FROM e.event_metadata->>'producerId') AS producer_id,
      count(*)::integer AS clicks,
      count(DISTINCT coalesce(nullif(btrim(e.visitor_id), ''), e.session_id))::integer AS unique_visitors
    FROM filtered e
    WHERE e.event_type = 'product_viewed'
      AND jsonb_typeof(e.event_metadata->'producerId') = 'string'
      AND length(trim(both FROM e.event_metadata->>'producerId')) > 0
    GROUP BY 1
  ),
  impressions AS (
    SELECT
      trim(both FROM elem.value #>> '{}') AS producer_id,
      count(*)::integer AS impressions
    FROM filtered e
    CROSS JOIN LATERAL jsonb_array_elements(
      CASE
        WHEN jsonb_typeof(e.event_metadata->'producerIds') = 'array'
          THEN e.event_metadata->'producerIds'
        ELSE '[]'::jsonb
      END
    ) AS elem(value)
    WHERE e.event_type = 'product_list_viewed'
      AND jsonb_typeof(elem.value) = 'string'
      AND length(trim(both FROM elem.value #>> '{}')) > 0
    GROUP BY 1
  ),
  ids AS (
    SELECT producer_id FROM clicks
    UNION
    SELECT producer_id FROM impressions
  )
  SELECT COALESCE(
    jsonb_object_agg(
      i.producer_id,
      jsonb_build_object(
        'impressions', COALESCE(im.impressions, 0),
        'clicks', COALESCE(c.clicks, 0),
        'uniqueVisitors', COALESCE(c.unique_visitors, 0),
        'ctr', CASE
          WHEN COALESCE(im.impressions, 0) > 0
            THEN COALESCE(c.clicks, 0)::double precision / im.impressions::double precision
          ELSE 0::double precision
        END
      )
    ),
    '{}'::jsonb
  )
  INTO v_producer
  FROM ids i
  LEFT JOIN clicks c ON c.producer_id = i.producer_id
  LEFT JOIN impressions im ON im.producer_id = i.producer_id;

  WITH filtered AS (
    SELECT
      e.event_type,
      e.event_metadata,
      e.visitor_id,
      e.session_id
    FROM public.user_events e
    WHERE e.event_type IN ('product_list_viewed', 'product_viewed')
      AND e.created_at >= (now() - make_interval(days => v_days))
      AND coalesce(e.event_metadata->>'likely_bot', 'false') <> 'true'
      AND (
        e.user_id IS NULL
        OR NOT EXISTS (
          SELECT 1
          FROM public.admin_metrics_excluded_profiles ex
          WHERE ex.profile_id = e.user_id
        )
      )
  ),
  pdp AS (
    SELECT
      trim(both FROM e.event_metadata->>'productId') AS product_id,
      count(*)::integer AS pdp_views,
      count(DISTINCT coalesce(nullif(btrim(e.visitor_id), ''), e.session_id))::integer AS unique_visitors
    FROM filtered e
    WHERE e.event_type = 'product_viewed'
      AND jsonb_typeof(e.event_metadata->'productId') = 'string'
      AND length(trim(both FROM e.event_metadata->>'productId')) > 0
    GROUP BY 1
  ),
  plp AS (
    SELECT
      trim(both FROM elem.value #>> '{}') AS product_id,
      count(*)::integer AS plp_views
    FROM filtered e
    CROSS JOIN LATERAL jsonb_array_elements(
      CASE
        WHEN jsonb_typeof(e.event_metadata->'productIds') = 'array'
          THEN e.event_metadata->'productIds'
        ELSE '[]'::jsonb
      END
    ) AS elem(value)
    WHERE e.event_type = 'product_list_viewed'
      AND jsonb_typeof(elem.value) = 'string'
      AND length(trim(both FROM elem.value #>> '{}')) > 0
    GROUP BY 1
  ),
  ids AS (
    SELECT product_id FROM pdp
    UNION
    SELECT product_id FROM plp
  )
  SELECT COALESCE(
    jsonb_object_agg(
      i.product_id,
      jsonb_build_object(
        'plpViews', COALESCE(pl.plp_views, 0),
        'pdpViews', COALESCE(pd.pdp_views, 0),
        'uniqueVisitors', COALESCE(pd.unique_visitors, 0),
        'conversionRate', CASE
          WHEN COALESCE(pl.plp_views, 0) > 0
            THEN COALESCE(pd.pdp_views, 0)::double precision / pl.plp_views::double precision
          ELSE 0::double precision
        END
      )
    ),
    '{}'::jsonb
  )
  INTO v_product
  FROM ids i
  LEFT JOIN pdp pd ON pd.product_id = i.product_id
  LEFT JOIN plp pl ON pl.product_id = i.product_id;

  INSERT INTO public.analytics_shop_view_snapshots (kind, lookback_days, payload, refreshed_at)
  VALUES
    ('producer_ctr', v_days, COALESCE(v_producer, '{}'::jsonb), now()),
    ('product_view', v_days, COALESCE(v_product, '{}'::jsonb), now())
  ON CONFLICT (kind) DO UPDATE
  SET
    lookback_days = EXCLUDED.lookback_days,
    payload = EXCLUDED.payload,
    refreshed_at = EXCLUDED.refreshed_at;
END;
$$;

COMMENT ON FUNCTION public.analytics_refresh_shop_view_aggregates(integer) IS
  'Rebuild producer CTR + product view JSON snapshots from user_events (excludes likely_bot; includes uniqueVisitors). service_role only.';

-- Refresh immediately so RPC readers see the new payload shape.
SELECT public.analytics_refresh_shop_view_aggregates(30);

REVOKE ALL ON FUNCTION public.analytics_refresh_shop_view_aggregates(integer) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.analytics_refresh_shop_view_aggregates(integer) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.analytics_refresh_shop_view_aggregates(integer) TO service_role;
