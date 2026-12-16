# PACT NS (Nerve System)

Shared knowledge for PACT and Dirty Wine, so that what one person, bot or tool learns is available to all of them: Claude, Grok bots, Cursor and people working by hand. Decided by Axel 2026-12-15 (build it into PACT admin instead of buying HQ).

Phase 1 (this doc): data model, per-agent keys, MCP tools, queue → decision flow, working routine. Later: import of existing knowledge (phase 2), admin UI (phase 3), semantic search (phase 4).

## Working routine for every agent

1. **Before work:** call `get_area_brief` for every area the work touches. A menu change touches `ux`, `seo` and `teknik`. Read the summary and the rules.
2. **During work:** follow the rules. If the task contradicts a rule, ask Axel with `ask_axel` instead of choosing yourself.
3. **After work:** log what was decided (`log_decision`, only decisions Axel made, with a link to his words) and what was learned (`log_learning`). Save data and analyses with `add_source`. A session that leaves nothing in PACT NS did not make PACT smarter.

## Entry types

| Type | What | Who may make it current (`gällande`) |
| --- | --- | --- |
| `beslut` | Something Axel decided or delegated | Any agent, with `source_link`/`source_ref` to Axel's words. Replacing a decision Axel confirmed becomes a question in Fråga Axel. |
| `regel` | Something that always applies | Only Axel, by approving `propose_rule` in Fråga Axel |
| `lärdom` | What happened, what we learned, what we do differently | Any agent. Never a conflict. |
| `underlag` | Data, analysis, comparisons, quotes | Any agent. Never a conflict. |
| `playbook` | How something is done, step by step | Any agent |
| `sammanfattning` | One page per area: what applies now | The area owner, with `set_area_brief` |

Areas: `seo`, `kommersiellt`, `marknadsföring`, `cro`, `ux`, `juridik`, `finans`, `logistik`, `produktdata`, `teknik`, `drift`. Company: `pact` (default), `dirtywine`, `both`.

Statuses: `gällande`, `öppen` (proposal), `konflikt`, `ersatt` (replaced, kept for history), `avvisad`.

## Trust rules

- `confirmed_by_axel` is never set by a tool. It is set by the database when Axel's answer in `ops_approval_queue` is the source, or later in admin. A bot saying "Axel approved" is not enough, the same rule as for merges.
- An entry Axel confirmed keeps its meaning. Only area, tags, `review_by` and links can change. To change the meaning, create a new entry with `supersedes_id`; that goes to Fråga Axel.
- Only rules and decisions can be conflicts (`flag_conflict`). Learnings and sources can stand side by side.
- Nothing is deleted. Replaced entries are `ersatt`, every change is kept in `ns_entry_versions`, every MCP write is in `mcp_audit_log` with the actor.
- Every change sends `expected_version` from the last read. If someone else changed the entry in between, the write is rejected; read again.
- No customer personal data, passwords or keys. Orders are referenced by id prefix. The tools reject e-mail addresses outside pactwines.com/dirtywine.se and strings that look like keys.

## Fråga Axel → PACT NS

A database trigger on `ops_approval_queue` (migration 333):

- A question linked to one proposed rule (`ns_entry_ids = [id]`): `godkänd`/`klar` → the rule becomes `gällande` and confirmed, and a rule it supersedes becomes `ersatt`. `avböjd` → `avvisad`.
- Any other answered question without links → a decision proposal (`beslut`, `öppen`, confirmed, no area yet, `external_id = queue:<id>`). The area owner files it with `update_entry` (set `area`, `status: gällande`).
- Conflicts (several linked entries) are resolved by the area owner after Axel's answer.

## MCP tools

Read (`ns:read`): `get_area_brief`, `search_knowledge`, `get_entry`, `list_entries`.

Write (`ns:write`): `log_learning`, `add_source`, `log_decision`, `propose_rule`, `update_entry`, `flag_conflict`, `set_area_brief`, `ask_axel`, `log_agent_action`.

With OAuth the write tools require `mcp:write` like every other write tool.

## Per-agent keys

Each bot gets its own key: `Authorization: Bearer pns_…`. Only the SHA-256 hash is stored (`ns_agent_keys`). The key's agent name is the author of everything the bot writes and the actor in `mcp_audit_log`; a bot cannot write under another name.

```bash
pnpm tsx scripts/ns-agent-key.ts create --agent Pierre --platform grok
pnpm tsx scripts/ns-agent-key.ts list
pnpm tsx scripts/ns-agent-key.ts revoke --id <uuid>
```

**Headers.** Send the key as `Authorization: Bearer pns_…`. Clients that reserve `Authorization` for their own OAuth flow and do not forward it (Grok) can send `X-API-Key: pns_…` (or `X-PACT-Agent-Key`) instead. Only agent keys are accepted in those headers.

**Shared platform key.** Grok uses one MCP connection for all its bots, so Grok has one shared key (`--shared`, agent name `Grok`). With a shared key every write must name the bot in `source_agent`; the server accepts only names registered in `ops_agents` and always uses the key's platform. The audit actor becomes `agent:Grok/<bot>`. A Grok bot cannot write as Axel or Claude, but Grok bots can in principle write as each other; per-bot keys remain available if a platform supports one connection per bot.

```bash
pnpm tsx scripts/ns-agent-key.ts create --agent Grok --platform grok --shared --scopes ns:read,ns:write,mcp:read
```

Scopes: `ns:read`, `ns:write` (default) give PACT NS, Fråga Axel and the agent log. Add `mcp:read` / `mcp:write` only when the agent needs the rest of PACT MCP (tasks, catalog, invoices …). Without them the other tools are neither listed nor callable.

## Names

`ops_agents` is the only registry of agent names. Grok bots and Claude skill personas share some names for different roles (Hugo, Saga, Oscar, Alex); in PACT NS a name always means the `ops_agents` entry. Claude skills are referred to by skill name (e.g. `pact-cto`).

## Underhåll utan schema

PACT NS sköts som en del av det vanliga arbetet, inte av ett schemalagt jobb:

- `get_area_brief` returnerar `underhall` när sammanfattningen saknas eller är äldre än områdets nyaste post, och listar poster vars `review_by` har passerat (`att_ompröva`). Den som arbetar i området gör punkterna när arbetet är klart.
- `log_learning`, `add_source`, `log_decision` och `propose_rule` returnerar `liknande_poster` när aktiva poster i samma område matchar titeln. Skribenten slår ihop dubbletter med `update_entry` och flaggar motsägelser med `flag_conflict`.
- `update_task` med status `done` påminner om att logga lärdomar och beslut.
- Regeln "Nya lärdomar dokumenteras alltid i PACT NS" (bekräftad av Axel 2026-12-15) gäller alla agenter.
