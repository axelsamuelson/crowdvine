-- 333: PACT NS (Nerve System) — shared knowledge base for people, bots and tools.
-- Additive only. Same access pattern as 242/293: RLS on, no anon/authenticated
-- access to secrets; reads and writes go through the service role (MCP, admin).
--
-- ns_entries            beslut, regler, lärdomar, underlag, playbooks, områdessammanfattningar
-- ns_entry_versions     full history; nothing is deleted, entries are marked ersatt
-- ns_agent_keys         one MCP API key per agent (hash only), with scopes
-- ops_approval_queue    + ns_entry_ids: links a question to the entries it is about
-- mcp_audit_log         + actor: which agent or auth type made the write
-- trigger               answered queue rows become decision proposals / activate rules

-- ── ns_entries ────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.ns_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  type text NOT NULL,
  area text,
  company text NOT NULL DEFAULT 'pact',
  status text NOT NULL DEFAULT 'öppen',
  title text NOT NULL,
  summary text,
  body text,
  source_agent text NOT NULL,
  source_platform text NOT NULL,
  source_link text,
  source_ref text,
  external_id text,
  confirmed_by_axel boolean NOT NULL DEFAULT false,
  confirmed_at timestamptz,
  decided_at date,
  review_by date,
  supersedes_id uuid REFERENCES public.ns_entries(id) ON DELETE SET NULL,
  goal_id uuid REFERENCES public.admin_goals(id) ON DELETE SET NULL,
  objective_id uuid REFERENCES public.admin_objectives(id) ON DELETE SET NULL,
  project_id uuid REFERENCES public.admin_projects(id) ON DELETE SET NULL,
  task_id uuid REFERENCES public.admin_tasks(id) ON DELETE SET NULL,
  tags text[] NOT NULL DEFAULT '{}',
  version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  -- Maintained by ns_entries_touch (array_to_string is not immutable, so no generated column).
  search tsvector,
  CONSTRAINT ns_entries_type_check CHECK (
    type IN ('beslut', 'regel', 'lärdom', 'underlag', 'playbook', 'sammanfattning')
  ),
  CONSTRAINT ns_entries_area_check CHECK (
    area IS NULL OR area IN (
      'seo', 'kommersiellt', 'marknadsföring', 'cro', 'ux', 'juridik',
      'finans', 'logistik', 'produktdata', 'teknik', 'drift'
    )
  ),
  -- Only proposals (öppen) may lack an area; filed entries always have one.
  CONSTRAINT ns_entries_area_required CHECK (area IS NOT NULL OR status = 'öppen'),
  CONSTRAINT ns_entries_company_check CHECK (company IN ('pact', 'dirtywine', 'both')),
  CONSTRAINT ns_entries_status_check CHECK (
    status IN ('gällande', 'öppen', 'konflikt', 'ersatt', 'avvisad')
  ),
  CONSTRAINT ns_entries_platform_check CHECK (
    source_platform IN ('grok', 'claude', 'cursor', 'manuell', 'system')
  ),
  -- Axel's confirmation must point to where his own words are.
  CONSTRAINT ns_entries_confirmed_needs_source CHECK (
    NOT confirmed_by_axel OR source_ref IS NOT NULL OR source_link IS NOT NULL
  ),
  CONSTRAINT ns_entries_external_id_unique UNIQUE (external_id),
  CONSTRAINT ns_entries_version_positive CHECK (version >= 1)
);

COMMENT ON TABLE public.ns_entries IS
  'PACT NS: shared knowledge. No PII or secrets. Never delete rows; mark ersatt/avvisad.';
COMMENT ON COLUMN public.ns_entries.confirmed_by_axel IS
  'true only when Axel''s own words are the source (answered ops_approval_queue row or admin). Never set from a bot''s claim.';
COMMENT ON COLUMN public.ns_entries.source_ref IS
  'Machine reference, e.g. ops_approval_queue:<uuid>, ops_agent_log:<uuid>, pr:403.';
COMMENT ON COLUMN public.ns_entries.external_id IS
  'Stable id for imports (e.g. grok-seo-01) so re-imports are idempotent.';

CREATE INDEX IF NOT EXISTS ns_entries_search_idx ON public.ns_entries USING gin (search);
CREATE INDEX IF NOT EXISTS ns_entries_area_type_status_idx
  ON public.ns_entries (area, type, status);
CREATE INDEX IF NOT EXISTS ns_entries_status_idx ON public.ns_entries (status, updated_at DESC);
CREATE INDEX IF NOT EXISTS ns_entries_review_by_idx
  ON public.ns_entries (review_by) WHERE review_by IS NOT NULL;
-- At most one current area summary per area and company.
CREATE UNIQUE INDEX IF NOT EXISTS ns_entries_one_summary_per_area
  ON public.ns_entries (area, company)
  WHERE type = 'sammanfattning' AND status = 'gällande';

-- ── ns_entry_versions ────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.ns_entry_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entry_id uuid NOT NULL REFERENCES public.ns_entries(id) ON DELETE CASCADE,
  version integer NOT NULL,
  snapshot jsonb NOT NULL,
  changed_by text NOT NULL,
  change_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ns_entry_versions_unique UNIQUE (entry_id, version)
);

CREATE INDEX IF NOT EXISTS ns_entry_versions_entry_idx
  ON public.ns_entry_versions (entry_id, version DESC);

-- ── ns_agent_keys ────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.ns_agent_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_name text NOT NULL,
  ops_agent_id uuid REFERENCES public.ops_agents(id) ON DELETE SET NULL,
  platform text NOT NULL,
  key_hash text NOT NULL,
  key_prefix text NOT NULL,
  scopes text[] NOT NULL DEFAULT ARRAY['ns:read', 'ns:write']::text[],
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz,
  revoked_at timestamptz,
  CONSTRAINT ns_agent_keys_hash_unique UNIQUE (key_hash),
  CONSTRAINT ns_agent_keys_platform_check CHECK (
    platform IN ('grok', 'claude', 'cursor', 'manuell', 'system')
  ),
  CONSTRAINT ns_agent_keys_scopes_check CHECK (
    scopes <@ ARRAY['ns:read', 'ns:write', 'mcp:read', 'mcp:write']::text[]
  )
);

COMMENT ON TABLE public.ns_agent_keys IS
  'One MCP key per agent. Only the SHA-256 hash is stored; the key is shown once at creation.';

CREATE INDEX IF NOT EXISTS ns_agent_keys_agent_idx ON public.ns_agent_keys (agent_name);

-- ── ops_approval_queue: link to NS entries ───────────────────────────────
ALTER TABLE public.ops_approval_queue
  ADD COLUMN IF NOT EXISTS ns_entry_ids uuid[];

COMMENT ON COLUMN public.ops_approval_queue.ns_entry_ids IS
  'PACT NS entries this question is about (proposed rule or conflict).';

-- ── mcp_audit_log: who wrote ─────────────────────────────────────────────
ALTER TABLE public.mcp_audit_log
  ADD COLUMN IF NOT EXISTS actor text;

COMMENT ON COLUMN public.mcp_audit_log.actor IS
  'Agent name for per-agent keys (agent:<name>), otherwise the auth type (api_key, oauth:<sub>).';

-- ── RLS ──────────────────────────────────────────────────────────────────
ALTER TABLE public.ns_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ns_entry_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ns_agent_keys ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.ns_entries FROM anon, authenticated;
REVOKE ALL ON public.ns_entry_versions FROM anon, authenticated;
REVOKE ALL ON public.ns_agent_keys FROM anon, authenticated;

GRANT ALL ON public.ns_entries TO service_role;
GRANT ALL ON public.ns_entry_versions TO service_role;
GRANT ALL ON public.ns_agent_keys TO service_role;

-- ── updated_at + search vector ───────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.ns_entries_touch()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    NEW.updated_at := now();
  END IF;
  NEW.search :=
    setweight(to_tsvector('swedish', coalesce(NEW.title, '')), 'A') ||
    setweight(to_tsvector('swedish', coalesce(NEW.summary, '')), 'B') ||
    setweight(to_tsvector('swedish', coalesce(NEW.body, '')), 'C') ||
    setweight(to_tsvector('simple', coalesce(array_to_string(NEW.tags, ' '), '')), 'B');
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS ns_entries_touch ON public.ns_entries;
CREATE TRIGGER ns_entries_touch
  BEFORE INSERT OR UPDATE ON public.ns_entries
  FOR EACH ROW EXECUTE FUNCTION public.ns_entries_touch();

-- ── Answered queue rows → NS ─────────────────────────────────────────────
-- 1. A question linked to exactly one proposed rule (ns_entry_ids = [id]):
--    godkänd → rule becomes gällande and confirmed; avböjd → avvisad.
-- 2. Any other answered question without NS links → a decision proposal
--    (status öppen, no area yet) so the area owner can file it. Idempotent via
--    external_id queue:<id>.
-- Conflicts (several linked entries) are resolved by the area owner after the
-- answer; the trigger does not guess which entry won.
CREATE OR REPLACE FUNCTION public.ns_on_approval_answered()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_entry public.ns_entries%ROWTYPE;
  v_ref text := 'ops_approval_queue:' || NEW.id::text;
BEGIN
  IF NEW.answered_at IS NULL OR NEW.answer IS NULL THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.answered_at IS NOT NULL AND OLD.answer IS NOT NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.ns_entry_ids IS NOT NULL AND cardinality(NEW.ns_entry_ids) = 1 THEN
    SELECT * INTO v_entry FROM public.ns_entries WHERE id = NEW.ns_entry_ids[1];
    IF FOUND AND v_entry.type = 'regel' AND v_entry.status = 'öppen' THEN
      INSERT INTO public.ns_entry_versions (entry_id, version, snapshot, changed_by, change_note)
      VALUES (v_entry.id, v_entry.version, to_jsonb(v_entry) - 'search', 'system', 'Före svar i Fråga Axel')
      ON CONFLICT (entry_id, version) DO NOTHING;

      IF NEW.status IN ('godkänd', 'klar') AND v_entry.area IS NOT NULL THEN
        UPDATE public.ns_entries
        SET status = 'gällande',
            confirmed_by_axel = true,
            confirmed_at = NEW.answered_at,
            source_ref = coalesce(source_ref, v_ref),
            version = version + 1
        WHERE id = v_entry.id;

        -- An approved rule that replaces another retires the old one.
        IF v_entry.supersedes_id IS NOT NULL THEN
          INSERT INTO public.ns_entry_versions (entry_id, version, snapshot, changed_by, change_note)
          SELECT o.id, o.version, to_jsonb(o) - 'search', 'system', 'Ersatt av ' || v_entry.id::text
          FROM public.ns_entries o
          WHERE o.id = v_entry.supersedes_id AND o.status NOT IN ('ersatt', 'avvisad')
          ON CONFLICT (entry_id, version) DO NOTHING;

          UPDATE public.ns_entries
          SET status = 'ersatt', version = version + 1
          WHERE id = v_entry.supersedes_id AND status NOT IN ('ersatt', 'avvisad');
        END IF;
      ELSIF NEW.status = 'avböjd' THEN
        UPDATE public.ns_entries
        SET status = 'avvisad',
            version = version + 1
        WHERE id = v_entry.id;
      END IF;
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.ns_entry_ids IS NOT NULL AND cardinality(NEW.ns_entry_ids) > 1 THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.ns_entries (
    type, area, company, status, title, summary, body,
    source_agent, source_platform, source_ref, external_id,
    confirmed_by_axel, confirmed_at, decided_at, task_id, project_id
  ) VALUES (
    'beslut',
    NULL,
    coalesce(NEW.company, 'pact'),
    'öppen',
    left(coalesce(NEW.question, NEW.title), 300),
    left(NEW.answer, 500),
    concat_ws(E'\n\n',
      'Fråga: ' || coalesce(NEW.question, NEW.title),
      'Svar: ' || NEW.answer,
      CASE WHEN NEW.recommendation IS NOT NULL THEN 'Rekommendation: ' || NEW.recommendation END,
      CASE WHEN NEW.context IS NOT NULL THEN 'Bakgrund: ' || NEW.context END
    ),
    coalesce(NEW.agent, 'okänd'),
    'system',
    v_ref,
    'queue:' || NEW.id::text,
    true,
    NEW.answered_at,
    (NEW.answered_at AT TIME ZONE 'Europe/Stockholm')::date,
    NEW.task_id,
    NEW.project_id
  )
  ON CONFLICT (external_id) DO NOTHING;

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  -- PACT NS must never block an answer in Fråga Axel. Log and keep the answer.
  RAISE WARNING 'ns_on_approval_answered failed for %: %', NEW.id, SQLERRM;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.ns_on_approval_answered() FROM PUBLIC;

DROP TRIGGER IF EXISTS ns_on_approval_answered ON public.ops_approval_queue;
CREATE TRIGGER ns_on_approval_answered
  AFTER INSERT OR UPDATE OF answer, answered_at, status ON public.ops_approval_queue
  FOR EACH ROW EXECUTE FUNCTION public.ns_on_approval_answered();
