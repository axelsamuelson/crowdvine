-- Analytics Rapporter (saved reports + whitelist RPC).
-- Commit only — do NOT apply to production without Axel's OK.
-- Prefix 326_: after 325_analytics_v08_exclude_test_profiles.sql.
--
-- Purchase linkage is EXACT via order_reservations.session_id (not approximate
-- analytics_session_facts.purchased). Exclusion matches analytics_v08_purchase_event_check:
--   COALESCE(is_test_purchase, false) IS NOT TRUE
--   AND (user_id IS NULL OR user_id NOT IN admin_metrics_excluded_profiles)
-- Slutfört = completed reservation rows (do NOT drop later cancelled/refunded).

-- ---------------------------------------------------------------------------
-- Saved reports (shared across all platform admins)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.analytics_saved_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 120),
  config jsonb NOT NULL,
  config_version smallint NOT NULL DEFAULT 1,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_analytics_saved_reports_updated_at
  ON public.analytics_saved_reports (updated_at DESC);

ALTER TABLE public.analytics_saved_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins manage analytics saved reports"
  ON public.analytics_saved_reports;
CREATE POLICY "Admins manage analytics saved reports"
  ON public.analytics_saved_reports
  FOR ALL
  TO authenticated
  USING (is_platform_admin())
  WITH CHECK (is_platform_admin());

REVOKE ALL ON public.analytics_saved_reports FROM anon;

COMMENT ON TABLE public.analytics_saved_reports IS
  'Admin Analys Rapporter: shared saved report configs (all platform admins).';

-- ---------------------------------------------------------------------------
-- Whitelist RPC — NEVER interpolate client strings into SQL
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.analytics_reports_rpc(p_config jsonb)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_site text;
  v_from date;
  v_to date;
  v_market text;
  v_country text;
  v_channel text;
  v_device text;
  v_invited text;
  v_dims text[];
  v_metrics text[];
  v_dim1 text;
  v_dim2 text;
  v_sort_key text;
  v_sort_dir text;
  v_earliest date := DATE '2026-08-07';
  v_i int;
  v_dim text;
  v_metric text;
  v_allowed_dims text[] := ARRAY[
    'day', 'week', 'month', 'channel', 'device', 'country', 'market',
    'landing_type', 'landing_path', 'language', 'referrer_domain'
  ];
  v_allowed_metrics text[] := ARRAY[
    'sessions', 'visitors', 'page_views', 'engaged', 'engagement_rate',
    'bounce_rate', 'plp_sessions', 'pdp_sessions', 'cart_sessions',
    'checkout_sessions', 'purchase_sessions', 'purchases',
    'purchase_value_sek', 'conversion_rate', 'median_duration_s'
  ];
  v_time_dims text[] := ARRAY['day', 'week', 'month'];
  v_time_count int := 0;
  v_clean_before bigint;
  v_clean_after bigint;
  v_unlinked bigint;
  v_refreshed_at timestamptz;
  v_total_rows bigint;
  v_rows jsonb;
  v_totals jsonb;
BEGIN
  IF p_config IS NULL OR jsonb_typeof(p_config) <> 'object' THEN
    RAISE EXCEPTION 'analytics_reports_rpc: config must be a JSON object';
  END IF;

  v_site := lower(btrim(COALESCE(p_config->>'site', 'pact')));
  IF v_site NOT IN ('pact', 'dirtywine') THEN
    RAISE EXCEPTION 'analytics_reports_rpc: unknown site %', v_site;
  END IF;

  BEGIN
    v_from := GREATEST((p_config->>'from')::date, v_earliest);
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'analytics_reports_rpc: invalid from date';
  END;
  BEGIN
    v_to := GREATEST((p_config->>'to')::date, v_earliest);
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'analytics_reports_rpc: invalid to date';
  END;
  IF v_from > v_to THEN
    RAISE EXCEPTION 'analytics_reports_rpc: from must be <= to';
  END IF;

  v_market := COALESCE(NULLIF(btrim(p_config->>'market'), ''), 'all');
  v_country := NULLIF(btrim(p_config->>'country'), '');
  v_channel := NULLIF(btrim(p_config->>'channel'), '');
  v_device := NULLIF(btrim(p_config->>'device'), '');
  v_invited := COALESCE(NULLIF(btrim(p_config->>'invited'), ''), 'include');

  IF v_invited NOT IN ('include', 'exclude', 'only', 'all') THEN
    RAISE EXCEPTION 'analytics_reports_rpc: unknown invited filter %', v_invited;
  END IF;
  IF v_channel IS NOT NULL AND v_channel = 'all' THEN
    v_channel := NULL;
  END IF;
  IF v_device IS NOT NULL AND v_device = 'all' THEN
    v_device := NULL;
  END IF;
  IF v_device IS NOT NULL AND v_device NOT IN ('mobile', 'desktop', 'tablet') THEN
    RAISE EXCEPTION 'analytics_reports_rpc: unknown device %', v_device;
  END IF;

  -- Dimensions (1–2, no duplicates, ≤1 time dim)
  SELECT COALESCE(array_agg(x), ARRAY[]::text[])
    INTO v_dims
  FROM jsonb_array_elements_text(COALESCE(p_config->'dimensions', '[]'::jsonb)) AS t(x);

  IF array_length(v_dims, 1) IS NULL OR array_length(v_dims, 1) < 1 THEN
    RAISE EXCEPTION 'analytics_reports_rpc: need 1–2 dimensions';
  END IF;
  IF array_length(v_dims, 1) > 2 THEN
    RAISE EXCEPTION 'analytics_reports_rpc: at most 2 dimensions';
  END IF;
  IF array_length(v_dims, 1) = 2 AND v_dims[1] = v_dims[2] THEN
    RAISE EXCEPTION 'analytics_reports_rpc: duplicate dimension';
  END IF;

  FOREACH v_dim IN ARRAY v_dims LOOP
    IF NOT (v_dim = ANY (v_allowed_dims)) THEN
      RAISE EXCEPTION 'analytics_reports_rpc: unknown dimension %', v_dim;
    END IF;
    IF v_dim = ANY (v_time_dims) THEN
      v_time_count := v_time_count + 1;
    END IF;
  END LOOP;
  IF v_time_count > 1 THEN
    RAISE EXCEPTION 'analytics_reports_rpc: at most one time dimension';
  END IF;

  v_dim1 := v_dims[1];
  v_dim2 := CASE WHEN array_length(v_dims, 1) >= 2 THEN v_dims[2] ELSE NULL END;

  -- Metrics (1–5, no duplicates)
  SELECT COALESCE(array_agg(x), ARRAY[]::text[])
    INTO v_metrics
  FROM jsonb_array_elements_text(COALESCE(p_config->'metrics', '[]'::jsonb)) AS t(x);

  IF array_length(v_metrics, 1) IS NULL OR array_length(v_metrics, 1) < 1 THEN
    RAISE EXCEPTION 'analytics_reports_rpc: need 1–5 metrics';
  END IF;
  IF array_length(v_metrics, 1) > 5 THEN
    RAISE EXCEPTION 'analytics_reports_rpc: at most 5 metrics';
  END IF;

  FOR v_i IN 1 .. array_length(v_metrics, 1) LOOP
    v_metric := v_metrics[v_i];
    IF NOT (v_metric = ANY (v_allowed_metrics)) THEN
      RAISE EXCEPTION 'analytics_reports_rpc: unknown metric %', v_metric;
    END IF;
    IF v_i > 1 AND v_metric = ANY (v_metrics[1:v_i - 1]) THEN
      RAISE EXCEPTION 'analytics_reports_rpc: duplicate metric %', v_metric;
    END IF;
  END LOOP;

  v_sort_key := COALESCE(NULLIF(btrim(p_config->>'sortKey'), ''), v_metrics[1]);
  v_sort_dir := lower(COALESCE(NULLIF(btrim(p_config->>'sortDir'), ''), 'desc'));
  IF v_sort_dir NOT IN ('asc', 'desc') THEN
    v_sort_dir := 'desc';
  END IF;

  -- Status: clean before filters (site + date + clean flags only)
  SELECT COUNT(*)::bigint
    INTO v_clean_before
  FROM analytics_session_facts f
  WHERE f.site = v_site
    AND f.day_sthlm BETWEEN v_from AND v_to
    AND f.is_clean IS TRUE
    AND NOT COALESCE(f.is_prerender_suspect, false)
    AND NOT COALESCE(f.is_geo_bot_suspect, false);

  SELECT MAX(f.refreshed_at)
    INTO v_refreshed_at
  FROM analytics_session_facts f
  WHERE f.site = v_site
    AND f.day_sthlm BETWEEN v_from AND v_to;

  WITH
  excluded_profiles AS (
    SELECT e.profile_id
    FROM admin_metrics_excluded_profiles e
  ),
  -- Valid purchases in Stockholm date window (V08 slutfört + exclusion)
  purchases AS (
    SELECT
      o.id,
      o.session_id,
      analytics_purchase_value_sek(
        analytics_wine_after_discount_sek(o.id),
        o.shipping_revenue_gross_cents
      ) AS purchase_value_sek
    FROM order_reservations o
    WHERE COALESCE(o.is_test_purchase, false) IS NOT TRUE
      AND (
        o.user_id IS NULL
        OR o.user_id NOT IN (SELECT profile_id FROM excluded_profiles)
      )
      AND (o.created_at AT TIME ZONE 'Europe/Stockholm')::date BETWEEN v_from AND v_to
  ),
  -- Clean sessions after all filters
  sessions AS (
    SELECT
      f.session_id,
      f.visitor_id,
      f.day_sthlm,
      f.channel,
      f.device,
      f.country_code,
      f.landing_type,
      f.landing_path,
      f.language,
      f.referrer_domain,
      f.page_views,
      f.is_engaged,
      f.reached_plp,
      f.reached_pdp,
      f.added_to_cart,
      f.reached_checkout,
      f.duration_s,
      CASE
        WHEN f.country_code IS NULL OR btrim(f.country_code) = '' THEN 'unknown'
        WHEN f.country_code = 'SE' THEN 'SE'
        ELSE 'other'
      END AS market_derived,
      CASE v_dim1
        WHEN 'day' THEN f.day_sthlm::text
        WHEN 'week' THEN (date_trunc('week', f.day_sthlm::timestamp)::date)::text
        WHEN 'month' THEN to_char(f.day_sthlm, 'YYYY-MM')
        WHEN 'channel' THEN COALESCE(NULLIF(btrim(f.channel), ''), 'unknown')
        WHEN 'device' THEN COALESCE(NULLIF(btrim(f.device), ''), 'unknown')
        WHEN 'country' THEN COALESCE(NULLIF(btrim(f.country_code), ''), 'unknown')
        WHEN 'market' THEN
          CASE
            WHEN f.country_code IS NULL OR btrim(f.country_code) = '' THEN 'unknown'
            WHEN f.country_code = 'SE' THEN 'SE'
            ELSE 'other'
          END
        WHEN 'landing_type' THEN COALESCE(NULLIF(btrim(f.landing_type), ''), 'other')
        WHEN 'landing_path' THEN COALESCE(NULLIF(f.landing_path, ''), '/')
        WHEN 'language' THEN COALESCE(NULLIF(btrim(f.language), ''), 'unknown')
        WHEN 'referrer_domain' THEN NULLIF(btrim(f.referrer_domain), '')
        ELSE NULL
      END AS d1,
      CASE
        WHEN v_dim2 IS NULL THEN NULL
        WHEN v_dim2 = 'day' THEN f.day_sthlm::text
        WHEN v_dim2 = 'week' THEN (date_trunc('week', f.day_sthlm::timestamp)::date)::text
        WHEN v_dim2 = 'month' THEN to_char(f.day_sthlm, 'YYYY-MM')
        WHEN v_dim2 = 'channel' THEN COALESCE(NULLIF(btrim(f.channel), ''), 'unknown')
        WHEN v_dim2 = 'device' THEN COALESCE(NULLIF(btrim(f.device), ''), 'unknown')
        WHEN v_dim2 = 'country' THEN COALESCE(NULLIF(btrim(f.country_code), ''), 'unknown')
        WHEN v_dim2 = 'market' THEN
          CASE
            WHEN f.country_code IS NULL OR btrim(f.country_code) = '' THEN 'unknown'
            WHEN f.country_code = 'SE' THEN 'SE'
            ELSE 'other'
          END
        WHEN v_dim2 = 'landing_type' THEN COALESCE(NULLIF(btrim(f.landing_type), ''), 'other')
        WHEN v_dim2 = 'landing_path' THEN COALESCE(NULLIF(f.landing_path, ''), '/')
        WHEN v_dim2 = 'language' THEN COALESCE(NULLIF(btrim(f.language), ''), 'unknown')
        WHEN v_dim2 = 'referrer_domain' THEN NULLIF(btrim(f.referrer_domain), '')
        ELSE NULL
      END AS d2
    FROM analytics_session_facts f
    WHERE f.site = v_site
      AND f.day_sthlm BETWEEN v_from AND v_to
      AND f.is_clean IS TRUE
      AND NOT COALESCE(f.is_prerender_suspect, false)
      AND NOT COALESCE(f.is_geo_bot_suspect, false)
      AND (v_channel IS NULL OR f.channel = v_channel)
      AND (v_device IS NULL OR f.device = v_device)
      AND analytics_v2_invited_matches(v_invited, f.is_invited_friend)
      AND (
        v_country IS NOT NULL AND f.country_code = upper(v_country)
        OR v_country IS NULL AND (
          v_market IS NULL OR v_market = '' OR v_market = 'all'
          OR (v_market = 'SE' AND f.country_code = 'SE')
          OR (v_market = 'unknown' AND (f.country_code IS NULL OR btrim(f.country_code) = ''))
          OR (v_market = 'other' AND f.country_code IS NOT NULL AND btrim(f.country_code) <> '' AND f.country_code <> 'SE')
          OR (v_market NOT IN ('SE', 'unknown', 'other', 'all') AND f.country_code = v_market)
        )
      )
  ),
  session_purchases AS (
    SELECT
      s.session_id,
      COUNT(p.id)::bigint AS purchases,
      COALESCE(SUM(p.purchase_value_sek), 0)::numeric AS purchase_value_sek
    FROM sessions s
    INNER JOIN purchases p
      ON p.session_id IS NOT NULL
     AND btrim(p.session_id) <> ''
     AND p.session_id = s.session_id
    GROUP BY s.session_id
  ),
  enriched AS (
    SELECT
      s.*,
      COALESCE(sp.purchases, 0)::bigint AS purchases,
      COALESCE(sp.purchase_value_sek, 0)::numeric AS purchase_value_sek,
      (COALESCE(sp.purchases, 0) > 0) AS has_purchase
    FROM sessions s
    LEFT JOIN session_purchases sp ON sp.session_id = s.session_id
  ),
  grouped AS (
    SELECT
      e.d1,
      e.d2,
      COUNT(*)::bigint AS sessions,
      COUNT(DISTINCT e.visitor_id)::bigint AS visitors,
      COALESCE(SUM(e.page_views), 0)::bigint AS page_views,
      COUNT(*) FILTER (WHERE e.is_engaged)::bigint AS engaged,
      COUNT(*) FILTER (WHERE e.reached_plp)::bigint AS plp_sessions,
      COUNT(*) FILTER (WHERE e.reached_pdp)::bigint AS pdp_sessions,
      COUNT(*) FILTER (WHERE e.added_to_cart)::bigint AS cart_sessions,
      COUNT(*) FILTER (WHERE e.reached_checkout)::bigint AS checkout_sessions,
      COUNT(*) FILTER (WHERE e.has_purchase)::bigint AS purchase_sessions,
      COALESCE(SUM(e.purchases), 0)::bigint AS purchases,
      COALESCE(SUM(e.purchase_value_sek), 0)::numeric AS purchase_value_sek,
      percentile_cont(0.5) WITHIN GROUP (ORDER BY e.duration_s)::numeric AS median_duration_s
    FROM enriched e
    GROUP BY e.d1, e.d2
  ),
  with_rates AS (
    SELECT
      g.*,
      CASE WHEN g.sessions > 0 THEN g.engaged::numeric / g.sessions ELSE NULL END AS engagement_rate,
      CASE WHEN g.sessions > 0 THEN (g.sessions - g.engaged)::numeric / g.sessions ELSE NULL END AS bounce_rate,
      CASE WHEN g.sessions > 0 THEN g.purchase_sessions::numeric / g.sessions ELSE NULL END AS conversion_rate
    FROM grouped g
  ),
  ordered AS (
    SELECT *
    FROM with_rates wr
    ORDER BY
      CASE
        WHEN v_sort_key = 'd1' OR v_sort_key = v_dim1 THEN wr.d1
        ELSE NULL
      END ASC NULLS LAST,
      CASE
        WHEN v_sort_dir = 'asc' THEN
          CASE v_sort_key
            WHEN 'sessions' THEN wr.sessions
            WHEN 'visitors' THEN wr.visitors
            WHEN 'page_views' THEN wr.page_views
            WHEN 'engaged' THEN wr.engaged
            WHEN 'engagement_rate' THEN wr.engagement_rate
            WHEN 'bounce_rate' THEN wr.bounce_rate
            WHEN 'plp_sessions' THEN wr.plp_sessions
            WHEN 'pdp_sessions' THEN wr.pdp_sessions
            WHEN 'cart_sessions' THEN wr.cart_sessions
            WHEN 'checkout_sessions' THEN wr.checkout_sessions
            WHEN 'purchase_sessions' THEN wr.purchase_sessions
            WHEN 'purchases' THEN wr.purchases
            WHEN 'purchase_value_sek' THEN wr.purchase_value_sek
            WHEN 'conversion_rate' THEN wr.conversion_rate
            WHEN 'median_duration_s' THEN wr.median_duration_s
            ELSE NULL
          END
        ELSE NULL
      END ASC NULLS LAST,
      CASE
        WHEN v_sort_dir = 'desc' THEN
          CASE v_sort_key
            WHEN 'sessions' THEN wr.sessions
            WHEN 'visitors' THEN wr.visitors
            WHEN 'page_views' THEN wr.page_views
            WHEN 'engaged' THEN wr.engaged
            WHEN 'engagement_rate' THEN wr.engagement_rate
            WHEN 'bounce_rate' THEN wr.bounce_rate
            WHEN 'plp_sessions' THEN wr.plp_sessions
            WHEN 'pdp_sessions' THEN wr.pdp_sessions
            WHEN 'cart_sessions' THEN wr.cart_sessions
            WHEN 'checkout_sessions' THEN wr.checkout_sessions
            WHEN 'purchase_sessions' THEN wr.purchase_sessions
            WHEN 'purchases' THEN wr.purchases
            WHEN 'purchase_value_sek' THEN wr.purchase_value_sek
            WHEN 'conversion_rate' THEN wr.conversion_rate
            WHEN 'median_duration_s' THEN wr.median_duration_s
            ELSE NULL
          END
        ELSE NULL
      END DESC NULLS LAST,
      wr.d1 ASC NULLS LAST,
      wr.d2 ASC NULLS LAST
  ),
  counted AS (
    SELECT COUNT(*)::bigint AS total_rows FROM ordered
  ),
  limited AS (
    SELECT o.*
    FROM ordered o
    LIMIT 500
  ),
  totals_base AS (
    SELECT
      COUNT(*)::bigint AS sessions,
      COUNT(DISTINCT e.visitor_id)::bigint AS visitors,
      COALESCE(SUM(e.page_views), 0)::bigint AS page_views,
      COUNT(*) FILTER (WHERE e.is_engaged)::bigint AS engaged,
      COUNT(*) FILTER (WHERE e.reached_plp)::bigint AS plp_sessions,
      COUNT(*) FILTER (WHERE e.reached_pdp)::bigint AS pdp_sessions,
      COUNT(*) FILTER (WHERE e.added_to_cart)::bigint AS cart_sessions,
      COUNT(*) FILTER (WHERE e.reached_checkout)::bigint AS checkout_sessions,
      COUNT(*) FILTER (WHERE e.has_purchase)::bigint AS purchase_sessions,
      COALESCE(SUM(e.purchases), 0)::bigint AS purchases,
      COALESCE(SUM(e.purchase_value_sek), 0)::numeric AS purchase_value_sek,
      percentile_cont(0.5) WITHIN GROUP (ORDER BY e.duration_s)::numeric AS median_duration_s
    FROM enriched e
  ),
  unlinked AS (
    SELECT COUNT(*)::bigint AS cnt
    FROM purchases p
    WHERE p.session_id IS NULL
       OR btrim(p.session_id) = ''
       OR NOT EXISTS (
         SELECT 1 FROM sessions s WHERE s.session_id = p.session_id
       )
  )
  SELECT
    (SELECT total_rows FROM counted),
    (SELECT COUNT(*)::bigint FROM sessions),
    (SELECT cnt FROM unlinked),
    COALESCE(
      (
        SELECT jsonb_agg(
          jsonb_strip_nulls(
            jsonb_build_object(
              'd1', l.d1,
              'd2', l.d2,
              'sessions', CASE WHEN 'sessions' = ANY (v_metrics) THEN l.sessions ELSE NULL END,
              'visitors', CASE WHEN 'visitors' = ANY (v_metrics) THEN l.visitors ELSE NULL END,
              'page_views', CASE WHEN 'page_views' = ANY (v_metrics) THEN l.page_views ELSE NULL END,
              'engaged', CASE WHEN 'engaged' = ANY (v_metrics) THEN l.engaged ELSE NULL END,
              'engagement_rate', CASE WHEN 'engagement_rate' = ANY (v_metrics) THEN l.engagement_rate ELSE NULL END,
              'bounce_rate', CASE WHEN 'bounce_rate' = ANY (v_metrics) THEN l.bounce_rate ELSE NULL END,
              'plp_sessions', CASE WHEN 'plp_sessions' = ANY (v_metrics) THEN l.plp_sessions ELSE NULL END,
              'pdp_sessions', CASE WHEN 'pdp_sessions' = ANY (v_metrics) THEN l.pdp_sessions ELSE NULL END,
              'cart_sessions', CASE WHEN 'cart_sessions' = ANY (v_metrics) THEN l.cart_sessions ELSE NULL END,
              'checkout_sessions', CASE WHEN 'checkout_sessions' = ANY (v_metrics) THEN l.checkout_sessions ELSE NULL END,
              'purchase_sessions', CASE WHEN 'purchase_sessions' = ANY (v_metrics) THEN l.purchase_sessions ELSE NULL END,
              'purchases', CASE WHEN 'purchases' = ANY (v_metrics) THEN l.purchases ELSE NULL END,
              'purchase_value_sek', CASE WHEN 'purchase_value_sek' = ANY (v_metrics) THEN l.purchase_value_sek ELSE NULL END,
              'conversion_rate', CASE WHEN 'conversion_rate' = ANY (v_metrics) THEN l.conversion_rate ELSE NULL END,
              'median_duration_s', CASE WHEN 'median_duration_s' = ANY (v_metrics) THEN l.median_duration_s ELSE NULL END
            )
          )
          ORDER BY
            CASE
              WHEN v_sort_key = 'd1' OR v_sort_key = v_dim1 THEN l.d1
              ELSE NULL
            END ASC NULLS LAST,
            CASE
              WHEN v_sort_dir = 'asc' THEN
                CASE v_sort_key
                  WHEN 'sessions' THEN l.sessions
                  WHEN 'visitors' THEN l.visitors
                  WHEN 'page_views' THEN l.page_views
                  WHEN 'engaged' THEN l.engaged
                  WHEN 'engagement_rate' THEN l.engagement_rate
                  WHEN 'bounce_rate' THEN l.bounce_rate
                  WHEN 'plp_sessions' THEN l.plp_sessions
                  WHEN 'pdp_sessions' THEN l.pdp_sessions
                  WHEN 'cart_sessions' THEN l.cart_sessions
                  WHEN 'checkout_sessions' THEN l.checkout_sessions
                  WHEN 'purchase_sessions' THEN l.purchase_sessions
                  WHEN 'purchases' THEN l.purchases
                  WHEN 'purchase_value_sek' THEN l.purchase_value_sek
                  WHEN 'conversion_rate' THEN l.conversion_rate
                  WHEN 'median_duration_s' THEN l.median_duration_s
                  ELSE NULL
                END
              ELSE NULL
            END ASC NULLS LAST,
            CASE
              WHEN v_sort_dir = 'desc' THEN
                CASE v_sort_key
                  WHEN 'sessions' THEN l.sessions
                  WHEN 'visitors' THEN l.visitors
                  WHEN 'page_views' THEN l.page_views
                  WHEN 'engaged' THEN l.engaged
                  WHEN 'engagement_rate' THEN l.engagement_rate
                  WHEN 'bounce_rate' THEN l.bounce_rate
                  WHEN 'plp_sessions' THEN l.plp_sessions
                  WHEN 'pdp_sessions' THEN l.pdp_sessions
                  WHEN 'cart_sessions' THEN l.cart_sessions
                  WHEN 'checkout_sessions' THEN l.checkout_sessions
                  WHEN 'purchase_sessions' THEN l.purchase_sessions
                  WHEN 'purchases' THEN l.purchases
                  WHEN 'purchase_value_sek' THEN l.purchase_value_sek
                  WHEN 'conversion_rate' THEN l.conversion_rate
                  WHEN 'median_duration_s' THEN l.median_duration_s
                  ELSE NULL
                END
              ELSE NULL
            END DESC NULLS LAST,
            l.d1 ASC NULLS LAST,
            l.d2 ASC NULLS LAST
        )
        FROM limited l
      ),
      '[]'::jsonb
    ),
    (
      SELECT jsonb_strip_nulls(
        jsonb_build_object(
          'sessions', CASE WHEN 'sessions' = ANY (v_metrics) THEN t.sessions ELSE NULL END,
          'visitors', CASE WHEN 'visitors' = ANY (v_metrics) THEN t.visitors ELSE NULL END,
          'page_views', CASE WHEN 'page_views' = ANY (v_metrics) THEN t.page_views ELSE NULL END,
          'engaged', CASE WHEN 'engaged' = ANY (v_metrics) THEN t.engaged ELSE NULL END,
          'engagement_rate',
            CASE WHEN 'engagement_rate' = ANY (v_metrics) THEN
              CASE WHEN t.sessions > 0 THEN t.engaged::numeric / t.sessions ELSE NULL END
            ELSE NULL END,
          'bounce_rate',
            CASE WHEN 'bounce_rate' = ANY (v_metrics) THEN
              CASE WHEN t.sessions > 0 THEN (t.sessions - t.engaged)::numeric / t.sessions ELSE NULL END
            ELSE NULL END,
          'plp_sessions', CASE WHEN 'plp_sessions' = ANY (v_metrics) THEN t.plp_sessions ELSE NULL END,
          'pdp_sessions', CASE WHEN 'pdp_sessions' = ANY (v_metrics) THEN t.pdp_sessions ELSE NULL END,
          'cart_sessions', CASE WHEN 'cart_sessions' = ANY (v_metrics) THEN t.cart_sessions ELSE NULL END,
          'checkout_sessions', CASE WHEN 'checkout_sessions' = ANY (v_metrics) THEN t.checkout_sessions ELSE NULL END,
          'purchase_sessions', CASE WHEN 'purchase_sessions' = ANY (v_metrics) THEN t.purchase_sessions ELSE NULL END,
          'purchases', CASE WHEN 'purchases' = ANY (v_metrics) THEN t.purchases ELSE NULL END,
          'purchase_value_sek', CASE WHEN 'purchase_value_sek' = ANY (v_metrics) THEN t.purchase_value_sek ELSE NULL END,
          'conversion_rate',
            CASE WHEN 'conversion_rate' = ANY (v_metrics) THEN
              CASE WHEN t.sessions > 0 THEN t.purchase_sessions::numeric / t.sessions ELSE NULL END
            ELSE NULL END,
          'median_duration_s', CASE WHEN 'median_duration_s' = ANY (v_metrics) THEN t.median_duration_s ELSE NULL END
        )
      )
      FROM totals_base t
    )
  INTO v_total_rows, v_clean_after, v_unlinked, v_rows, v_totals;

  RETURN jsonb_build_object(
    'rows', COALESCE(v_rows, '[]'::jsonb),
    'totals', COALESCE(v_totals, '{}'::jsonb),
    'status', jsonb_build_object(
      'clean_before_filters', COALESCE(v_clean_before, 0),
      'clean_after_filters', COALESCE(v_clean_after, 0),
      'unlinked_purchases', COALESCE(v_unlinked, 0),
      'refreshed_at', v_refreshed_at,
      'truncated', COALESCE(v_total_rows, 0) > 500,
      'total_rows', COALESCE(v_total_rows, 0)
    )
  );
END;
$$;

COMMENT ON FUNCTION public.analytics_reports_rpc(jsonb) IS
  'Analys Rapporter: whitelist dimensions/metrics over clean session facts with exact session_id purchase linkage (V08 exclusion). Service role only.';

REVOKE ALL ON FUNCTION public.analytics_reports_rpc(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.analytics_reports_rpc(jsonb) TO service_role;
