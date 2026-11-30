-- Canonical grape_varieties list + color column (nullable; colors filled later).
-- Idempotent: safe to re-run. Does not delete leftover legacy rows
-- (Carménère, Sangiovese, Tempranillo, Piquepoul Rouge, Rouge du Pays,
-- Terret Alicante, Muscat, etc.).

BEGIN;

-- 1. color column (do not backfill values)
ALTER TABLE public.grape_varieties
  ADD COLUMN IF NOT EXISTS color text NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'grape_varieties_color_check'
      AND conrelid = 'public.grape_varieties'::regclass
  ) THEN
    ALTER TABLE public.grape_varieties
      ADD CONSTRAINT grape_varieties_color_check
      CHECK (color IS NULL OR color IN ('red', 'white', 'grey'));
  END IF;
END $$;

COMMENT ON COLUMN public.grape_varieties.color IS
  'Grape skin color: red | white | grey. Nullable until product backfill.';

-- 2. Merge stale names into canonical rows
DO $$
DECLARE
  rec record;
  src_id uuid;
  tgt_id uuid;
BEGIN
  FOR rec IN
    SELECT *
    FROM (
      VALUES
        ('Syrah/Shiraz', 'Syrah'),
        ('Rousanne', 'Roussanne'),
        ('Massanne', 'Marsanne'),
        ('Picquepoul Blanc', 'Piquepoul Blanc'),
        ('Lladoner Pelut', 'Lledoner Pelut'),
        ('Semillon', 'Sémillon'),
        ('Muscat (Petit Grain Blanc)', 'Muscat Blanc à Petits Grains'),
        ('Pinot Grigio', 'Pinot Gris')
    ) AS m(from_name, to_name)
  LOOP
    SELECT g.id
    INTO src_id
    FROM public.grape_varieties g
    WHERE g.name = rec.from_name
    LIMIT 1;

    IF src_id IS NULL THEN
      CONTINUE;
    END IF;

    SELECT g.id
    INTO tgt_id
    FROM public.grape_varieties g
    WHERE lower(g.name) = lower(rec.to_name)
      AND g.id <> src_id
    LIMIT 1;

    IF tgt_id IS NULL THEN
      UPDATE public.grape_varieties
      SET name = rec.to_name,
          updated_at = now()
      WHERE id = src_id
        AND name IS DISTINCT FROM rec.to_name;
    ELSE
      -- Drop links that would violate UNIQUE(wine_id, grape_variety_id)
      DELETE FROM public.wine_grape_varieties wgv
      WHERE wgv.grape_variety_id = src_id
        AND EXISTS (
          SELECT 1
          FROM public.wine_grape_varieties t
          WHERE t.wine_id = wgv.wine_id
            AND t.grape_variety_id = tgt_id
        );

      UPDATE public.wine_grape_varieties
      SET grape_variety_id = tgt_id
      WHERE grape_variety_id = src_id;

      DELETE FROM public.grape_varieties
      WHERE id = src_id;
    END IF;
  END LOOP;
END $$;

-- 3. Insert missing canonical names (case-insensitive)
INSERT INTO public.grape_varieties (name)
SELECT v.name
FROM (
  VALUES
    ('Abouriou'),
    ('Albariño'),
    ('Aligoté'),
    ('Altesse'),
    ('Assyrtiko'),
    ('Auxerrois'),
    ('Baga'),
    ('Bastardo'),
    ('Bianco Gentile'),
    ('Bourboulenc'),
    ('Cabernet Franc'),
    ('Carcaghjolu Neru'),
    ('Carignan Gris'),
    ('Chasselas'),
    ('Chenanson'),
    ('Clairette Rose'),
    ('Codivarta'),
    ('Colombard'),
    ('Counoise'),
    ('Douce Noire'),
    ('Enfariné'),
    ('Fer Servadou'),
    ('Gamay'),
    ('Gamay d''Auvergne'),
    ('Genovèse'),
    ('Godello'),
    ('Grand Noir de la Calmette'),
    ('Grolleau'),
    ('Gros Manseng'),
    ('Jacquère'),
    ('Lledoner Pelut'),
    ('Macabeu'),
    ('Mauzac'),
    ('Melon de Bourgogne'),
    ('Mencía'),
    ('Meunier'),
    ('Mondeuse Blanche'),
    ('Morastel'),
    ('Mouyssaguès'),
    ('Muscat Blanc à Petits Grains'),
    ('Muscat d''Alexandrie'),
    ('Niellucciu'),
    ('Négret de Banhars'),
    ('Négrette'),
    ('Oeillade'),
    ('Palomino Fino'),
    ('Petit Courbu'),
    ('Petit Manseng'),
    ('Petite Arvine'),
    ('Pineau d''Aunis'),
    ('Pinot'),
    ('Pinot Gris'),
    ('Piquepoul Blanc'),
    ('Poulsard'),
    ('Sauvignon Gris'),
    ('Savagnin'),
    ('Savagnin Rose'),
    ('Sciaccarellu'),
    ('Sylvaner'),
    ('Syrah'),
    ('Sémillon'),
    ('Tannat'),
    ('Terret'),
    ('Trousseau'),
    ('Vaccarèse'),
    ('Verdesse'),
    ('Xarel·lo'),
    ('Zinfandel')
) AS v(name)
WHERE NOT EXISTS (
  SELECT 1
  FROM public.grape_varieties g
  WHERE lower(g.name) = lower(v.name)
);

-- 4. Unique index on lower(name) when no equivalent exists and no conflicts
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_indexes
    WHERE schemaname = 'public'
      AND tablename = 'grape_varieties'
      AND (
        indexdef ILIKE '%lower(name)%'
        OR indexdef ILIKE '%lower((name)%'
      )
  ) THEN
    RETURN;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.grape_varieties
    GROUP BY lower(name)
    HAVING COUNT(*) > 1
  ) THEN
    RAISE NOTICE
      'Skipping grape_varieties lower(name) unique index: duplicate lower(name) rows remain';
    RETURN;
  END IF;

  CREATE UNIQUE INDEX grape_varieties_name_lower_uidx
    ON public.grape_varieties (lower(name));
END $$;

COMMIT;
