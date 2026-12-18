-- Lucka 6: analytics_path_from_url turned homepage '/' into NULL.
-- Cause: trailing-slash strip + NULLIF('', '') on the root path.
-- Fix: keep '/' as '/'. Idempotent CREATE OR REPLACE.
-- Do NOT apply to prod from the agent — Axel owns prod migrations.

CREATE OR REPLACE FUNCTION analytics_path_from_url(page_url text)
RETURNS text
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
AS $$
  SELECT CASE
    WHEN page_url IS NULL OR btrim(page_url) = '' THEN NULL
    ELSE (
      WITH extracted AS (
        SELECT CASE
          WHEN page_url ~ '^https?://' THEN
            COALESCE(
              substring(page_url FROM '://[^/]+(/[^?#]*)'),
              -- Bare origin with no path segment (https://host or https://host?)
              CASE
                WHEN page_url ~ '^https?://[^/?#]+/?([?#]|$)' THEN '/'
                ELSE NULL
              END
            )
          ELSE NULLIF(
            split_part(split_part(btrim(page_url), '?', 1), '#', 1),
            ''
          )
        END AS raw_path
      )
      SELECT CASE
        WHEN raw_path IS NULL THEN NULL
        -- Root must stay '/' (do not NULLIF after stripping the only slash)
        WHEN raw_path IN ('/', '') THEN '/'
        ELSE NULLIF(regexp_replace(raw_path, '/$', ''), '')
      END
      FROM extracted
    )
  END;
$$;

COMMENT ON FUNCTION analytics_path_from_url(text) IS
  'Extract path from absolute/relative URL without query/hash. Homepage is ''/'', never NULL. Trailing slashes stripped except root.';

-- Soft backfill: start landings that lost '/' to NULL via the old helper.
UPDATE analytics_session_facts
SET landing_path = '/'
WHERE landing_path IS NULL
  AND landing_type = 'start';
