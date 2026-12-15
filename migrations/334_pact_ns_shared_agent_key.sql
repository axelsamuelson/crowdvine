-- 334: PACT NS — shared platform keys.
-- Grok uses one MCP connection for all bots, so one key serves many agents.
-- A shared key lets the caller name the agent (source_agent) per write; the
-- server only accepts names registered in ops_agents. Non-shared keys keep
-- writing under the key's own agent name.

ALTER TABLE public.ns_agent_keys
  ADD COLUMN IF NOT EXISTS shared boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.ns_agent_keys.shared IS
  'true = one key for several agents on the same platform (e.g. all Grok bots). Writes must name a registered ops_agents agent.';
