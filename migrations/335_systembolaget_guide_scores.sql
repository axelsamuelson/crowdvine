-- Migration 335: Systembolaget guide scores (Taste / Value / Heritage).
-- Nullable 0–100 integers on curated rows; exposed via systembolaget_guide_wines.
-- Sources stay in fact_sheet (never public). Feature flag SYSTEMBOLAGET_GUIDE_SCORES
-- stays OFF by default in app code.

ALTER TABLE public.systembolaget_curated
  ADD COLUMN IF NOT EXISTS taste_score smallint
    CHECK (taste_score IS NULL OR taste_score BETWEEN 0 AND 100),
  ADD COLUMN IF NOT EXISTS value_score smallint
    CHECK (value_score IS NULL OR value_score BETWEEN 0 AND 100),
  ADD COLUMN IF NOT EXISTS heritage_score smallint
    CHECK (heritage_score IS NULL OR heritage_score BETWEEN 0 AND 100),
  ADD COLUMN IF NOT EXISTS taste_source_vintage smallint
    CHECK (
      taste_source_vintage IS NULL
      OR taste_source_vintage BETWEEN 1900 AND 2100
    );

COMMENT ON COLUMN public.systembolaget_curated.taste_source_vintage IS
  'Vintage the Taste score applies to. Shown on guide cards (places 1–20) only when it differs from systembolaget_products.vintage. Score sources stay in fact_sheet and are never shown publicly.';

-- Append new columns LAST so CREATE OR REPLACE VIEW keeps working without DROP.
-- Preserve security_invoker = true (set in migration 243).
CREATE OR REPLACE VIEW public.systembolaget_guide_wines
WITH (security_invoker = true) AS
SELECT
  c.id,
  c.product_number,
  c.verdict,
  c.category,
  c.editorial_note_sv,
  c.editorial_note_en,
  c.producer_note_sv,
  c.producer_note_en,
  c.top_100_producer_name,
  c.sort_order,
  c.previous_sort_order,
  c.first_published_at,
  c.last_reviewed_at,
  CASE
    WHEN c.previous_sort_order IS NULL THEN 'new'::text
    WHEN c.sort_order < c.previous_sort_order THEN 'up'::text
    WHEN c.sort_order > c.previous_sort_order THEN 'down'::text
    ELSE 'unchanged'::text
  END AS rank_status,
  CASE
    WHEN c.previous_sort_order IS NULL THEN NULL::integer
    ELSE (c.previous_sort_order - c.sort_order)
  END AS rank_delta,
  p.name_bold,
  p.name_thin,
  p.producer_name,
  p.category_level_2,
  p.country,
  p.origin_level_1,
  p.vintage,
  p.price,
  p.volume,
  p.alcohol_percentage,
  p.grapes,
  p.assortment_text,
  p.is_organic,
  p.image_url,
  p.synced_at,
  p.availability_state,
  p.store_count,
  c.wine_score,
  c.score_adjust,
  p.product_launch_date,
  c.previous_rank,
  c.taste_score,
  c.value_score,
  c.heritage_score,
  c.taste_source_vintage
FROM public.systembolaget_curated c
JOIN public.systembolaget_products p USING (product_number)
WHERE c.is_published = true
  AND c.verdict = ANY (ARRAY['recommended'::text, 'avoid'::text])
  AND p.availability_state = ANY (ARRAY['available'::text, 'limited'::text]);

COMMENT ON VIEW public.systembolaget_guide_wines IS
  'Published recommended/avoid wines that are available or limited. New columns must be appended last so CREATE OR REPLACE keeps working.';

GRANT SELECT ON public.systembolaget_guide_wines TO anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';
