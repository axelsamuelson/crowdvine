import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// ── Fake Supabase: just enough for key lookup, entry insert and audit ────────
type Call = { table: string; op: string; payload?: unknown };
const calls: Call[] = [];
let agentKeyRow: Record<string, unknown> | null = null;
const REGISTERED_AGENTS = ["Pierre", "Oscar"];

function builder(table: string) {
  let op = "select";
  let payload: unknown;
  let ilikeValue: string | null = null;
  const b: Record<string, unknown> = {};
  const chain = () => b;
  for (const m of ["select", "eq", "not", "or", "order", "limit", "range", "lte", "is"]) {
    b[m] = chain;
  }
  b.ilike = (_col: string, v: string) => {
    ilikeValue = v;
    return b;
  };
  b.insert = (p: unknown) => {
    op = "insert";
    payload = p;
    calls.push({ table, op, payload });
    return b;
  };
  b.update = (p: unknown) => {
    op = "update";
    payload = p;
    calls.push({ table, op, payload });
    return b;
  };
  const result = () => {
    if (table === "ns_agent_keys" && op === "select") {
      return { data: agentKeyRow, error: null };
    }
    if (table === "ops_agents" && op === "select") {
      const hit = REGISTERED_AGENTS.find(
        (n) => n.toLowerCase() === (ilikeValue ?? "").toLowerCase(),
      );
      return { data: hit ? { name: hit } : null, error: null };
    }
    if (table === "ns_entries" && op === "insert") {
      return {
        data: { id: "11111111-1111-4111-8111-111111111111", version: 1, ...(payload as object) },
        error: null,
      };
    }
    return { data: null, error: null };
  };
  b.maybeSingle = async () => result();
  b.single = async () => result();
  b.then = (resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) =>
    Promise.resolve(result()).then(resolve, reject);
  return b;
}

vi.mock("@/lib/supabase-admin", () => ({
  getSupabaseAdmin: () => ({ from: (t: string) => builder(t) }),
}));

vi.mock("@/lib/mcp/auth/verify-access-token", () => ({
  verifyAuth0AccessToken: async () => ({ ok: false, message: "JWT invalid" }),
}));

import { checkNsContent } from "@/lib/ns/content-guard";
import {
  NsError,
  buildPrefixTsQuery,
  validateEntryPatch,
  type NsEntryRow,
} from "@/lib/ns/entries";
import {
  agentKeyAllowsTool,
  checkJsonRpcAgentScopes,
  generateAgentKey,
  hashAgentKey,
  isAgentKey,
  NS_READ_TOOLS,
  NS_WRITE_TOOLS,
  parseScopes,
} from "@/lib/mcp/auth/agent-keys";
import { toolRequiresWriteScope } from "@/lib/mcp/auth/tool-scopes";
import { registerNsTools, resolveNsSource } from "@/lib/mcp/tools/ns";
import { runWithMcpActor } from "@/lib/mcp/utils/actor-context";
import { handleMcpRequest } from "@/lib/mcp/handle-mcp-request";

function entry(overrides: Partial<NsEntryRow> = {}): NsEntryRow {
  return {
    id: "e1",
    type: "beslut",
    area: "seo",
    company: "pact",
    status: "gällande",
    title: "Titel",
    summary: null,
    body: null,
    source_agent: "Pierre",
    source_platform: "grok",
    source_link: null,
    source_ref: null,
    external_id: null,
    confirmed_by_axel: false,
    confirmed_at: null,
    decided_at: null,
    review_by: null,
    supersedes_id: null,
    goal_id: null,
    objective_id: null,
    project_id: null,
    task_id: null,
    tags: [],
    version: 1,
    created_at: "2026-12-15T00:00:00Z",
    updated_at: "2026-12-15T00:00:00Z",
    ...overrides,
  };
}

describe("PACT NS content guard", () => {
  it("allows PACT addresses and plain text", () => {
    expect(checkNsContent({ body: "Svara från customer@pactwines.com, order 01b97973." })).toEqual({
      ok: true,
    });
  });

  it("rejects personal e-mail addresses", () => {
    const res = checkNsContent({ body: "Kunden anna.svensson@gmail.com klagade" });
    expect(res.ok).toBe(false);
  });

  it("rejects things that look like secrets", () => {
    expect(checkNsContent({ body: "nyckel sk_live_abcdefghijklmnop" }).ok).toBe(false);
    expect(checkNsContent({ body: `key ${"pns_" + "a".repeat(40)}` }).ok).toBe(false);
  });
});

describe("PACT NS search query", () => {
  it("prefixes terms and strips tsquery syntax", () => {
    expect(buildPrefixTsQuery("Länkar meny", " & ")).toBe("länkar:* & meny:*");
    expect(buildPrefixTsQuery("a & b | !c:* PR #324", " | ")).toBe("pr:* | 324:*");
    expect(buildPrefixTsQuery("!!", " & ")).toBeNull();
  });
});

describe("PACT NS trust rules (validateEntryPatch)", () => {
  it("blocks changing meaning of an entry Axel confirmed", () => {
    const confirmed = entry({ confirmed_by_axel: true, source_ref: "ops_approval_queue:x" });
    expect(() => validateEntryPatch(confirmed, { body: "ny text" })).toThrow(NsError);
    expect(() => validateEntryPatch(confirmed, { title: "Ny titel" })).toThrow(/bekräftad/);
  });

  it("allows filing a confirmed queue proposal (area + gällande)", () => {
    const proposal = entry({
      area: null,
      status: "öppen",
      confirmed_by_axel: true,
      source_ref: "ops_approval_queue:x",
    });
    expect(validateEntryPatch(proposal, { area: "logistik", status: "gällande" })).toEqual({
      area: "logistik",
      status: "gällande",
    });
  });

  it("allows tags and review_by on confirmed entries", () => {
    const confirmed = entry({ confirmed_by_axel: true, source_ref: "x" });
    expect(validateEntryPatch(confirmed, { tags: ["meny"], review_by: "2027-03-01" })).toEqual({
      tags: ["meny"],
      review_by: "2027-03-01",
    });
  });

  it("never lets a rule become gällande outside Fråga Axel", () => {
    const rule = entry({ type: "regel", status: "öppen" });
    expect(() => validateEntryPatch(rule, { status: "gällande" })).toThrow(/Fråga Axel/);
  });

  it("routes conflicts and replacements through their own tools", () => {
    expect(() => validateEntryPatch(entry(), { status: "konflikt" })).toThrow(/flag_conflict/);
    expect(() => validateEntryPatch(entry(), { status: "ersatt" })).toThrow(/supersedes_id/);
  });

  it("refuses edits to replaced entries and empty patches", () => {
    expect(() => validateEntryPatch(entry({ status: "ersatt" }), { tags: ["x"] })).toThrow();
    expect(() => validateEntryPatch(entry(), {})).toThrow(/Inget att ändra/);
  });

  it("requires an area before an entry becomes gällande", () => {
    const proposal = entry({ area: null, status: "öppen", type: "lärdom" });
    expect(() => validateEntryPatch(proposal, { status: "gällande" })).toThrow(/area/);
  });
});

describe("PACT NS agent keys", () => {
  it("generates prefixed keys and stores only hashes", () => {
    const { key, hash, prefix } = generateAgentKey();
    expect(isAgentKey(key)).toBe(true);
    expect(key.startsWith("pns_")).toBe(true);
    expect(hash).toBe(hashAgentKey(key));
    expect(hash).not.toContain(key);
    expect(prefix).toBe(key.slice(0, 10));
    expect(isAgentKey("pns_short")).toBe(false);
  });

  it("maps scopes to tools", () => {
    const nsOnly = parseScopes(["ns:read", "ns:write", "bogus"]);
    expect([...nsOnly]).toEqual(["ns:read", "ns:write"]);
    expect(agentKeyAllowsTool(nsOnly, "get_area_brief")).toBe(true);
    expect(agentKeyAllowsTool(nsOnly, "ask_axel")).toBe(true);
    expect(agentKeyAllowsTool(nsOnly, "list_tasks")).toBe(false);
    expect(agentKeyAllowsTool(nsOnly, "issue_invoice")).toBe(false);

    const readAll = parseScopes(["ns:read", "mcp:read"]);
    expect(agentKeyAllowsTool(readAll, "list_tasks")).toBe(true);
    expect(agentKeyAllowsTool(readAll, "log_learning")).toBe(false);
    expect(agentKeyAllowsTool(readAll, "update_task")).toBe(false);
  });

  it("rejects out-of-scope tool calls before the transport", () => {
    const scopes = parseScopes(["ns:read"]);
    expect(
      checkJsonRpcAgentScopes(
        { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "log_decision" } },
        scopes,
      ).ok,
    ).toBe(false);
  });
});

describe("PACT NS tool registration and scopes", () => {
  it("registers every NS tool, and every NS write tool needs mcp:write for OAuth", () => {
    const registered: string[] = [];
    registerNsTools(
      { registerTool: (name: string) => registered.push(name) } as never,
      {} as never,
    );
    expect(new Set(registered)).toEqual(new Set([...NS_READ_TOOLS, ...NS_WRITE_TOOLS]));
    for (const t of NS_WRITE_TOOLS) expect(toolRequiresWriteScope(t)).toBe(true);
    for (const t of NS_READ_TOOLS) expect(toolRequiresWriteScope(t)).toBe(false);
  });

  const fakeSb = { from: (t: string) => builder(t) } as never;

  it("per-agent keys always write under their registered name", async () => {
    const src = await runWithMcpActor(
      { label: "agent:Pierre", agentName: "Pierre", agentPlatform: "grok" },
      () => resolveNsSource(fakeSb, { source_agent: "Axel", source_platform: "manuell" }),
    );
    expect(src).toEqual({ source_agent: "Pierre", source_platform: "grok" });
  });

  it("a shared key accepts registered agent names only, on the key's platform", async () => {
    const actor = { label: "agent:Grok", agentName: "Grok", agentPlatform: "grok", sharedKey: true };
    const src = await runWithMcpActor(actor, () =>
      resolveNsSource(fakeSb, { source_agent: "oscar", source_platform: "claude" }),
    );
    expect(src).toEqual({ source_agent: "Oscar", source_platform: "grok" });
    expect(actor.label).toBe("agent:Grok/Oscar");

    await expect(
      runWithMcpActor({ ...actor }, () => resolveNsSource(fakeSb, { source_agent: "Axel" })),
    ).rejects.toThrow(/ops_agents/);
    await expect(
      runWithMcpActor({ ...actor }, () => resolveNsSource(fakeSb, {})),
    ).rejects.toThrow(/source_agent/);
  });

  it("other callers must say who they are", async () => {
    await expect(resolveNsSource(fakeSb, {})).rejects.toThrow(NsError);
    expect(
      await resolveNsSource(fakeSb, { source_agent: "claude", source_platform: "claude" }),
    ).toEqual({ source_agent: "claude", source_platform: "claude" });
  });
});

describe("PACT NS over HTTP with an agent key", () => {
  const envSnapshot = { ...process.env };
  const { key } = generateAgentKey();

  beforeEach(() => {
    calls.length = 0;
    process.env.MCP_AUTH_MODE = "api_key";
    process.env.MCP_API_KEY = "full-key-not-used-here";
    agentKeyRow = {
      id: "k1",
      agent_name: "Pierre",
      platform: "grok",
      scopes: ["ns:read", "ns:write"],
      revoked_at: null,
    };
  });

  afterEach(() => {
    for (const k of Object.keys(process.env)) {
      if (!(k in envSnapshot)) delete process.env[k];
    }
    Object.assign(process.env, envSnapshot);
  });

  function post(body: unknown, bearer = key, extraHeaders: Record<string, string> = {}) {
    const auth: Record<string, string> = bearer ? { authorization: `Bearer ${bearer}` } : {};
    return handleMcpRequest(
      new Request("http://localhost/api/mcp", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
          ...auth,
          ...extraHeaders,
        },
        body: JSON.stringify(body),
      }),
    );
  }

  it("accepts the agent key in X-API-Key when Authorization is not sent (Grok)", async () => {
    const list = { jsonrpc: "2.0", id: 1, method: "tools/list", params: {} };
    expect((await post(list, "", { "x-api-key": key })).status).toBe(200);
    expect((await post(list, "", { "x-pact-agent-key": `Bearer ${key}` })).status).toBe(200);
    // Only agent keys are accepted outside Authorization.
    expect((await post(list, "", { "x-api-key": "full-key-not-used-here" })).status).toBe(401);
  });

  it("lists only the tools the key's scopes allow", async () => {
    const res = await post({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} });
    expect(res.status).toBe(200);
    const json = (await res.json()) as { result: { tools: Array<{ name: string }> } };
    const names = new Set(json.result.tools.map((t) => t.name));
    expect(names).toEqual(new Set([...NS_READ_TOOLS, ...NS_WRITE_TOOLS]));
  });

  it("sends the PACT NS routine as server instructions on initialize", async () => {
    const res = await post({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2025-03-26",
        capabilities: {},
        clientInfo: { name: "test", version: "1" },
      },
    });
    expect(res.status).toBe(200);
    const json = (await res.json()) as { result: { instructions?: string } };
    expect(json.result.instructions).toContain("get_area_brief");
    expect(json.result.instructions).toContain("source_agent");
  });

  it("returns 403 for tools outside the key's scopes", async () => {
    const res = await post({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name: "list_tasks", arguments: {} },
    });
    expect(res.status).toBe(403);
  });

  it("with a shared key, writes under the named bot and records key/bot as actor", async () => {
    agentKeyRow = { ...agentKeyRow, agent_name: "Grok", shared: true };
    const res = await post({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: {
        name: "log_learning",
        arguments: {
          area: "logistik",
          title: "UPS levererar inte vin B2C till Sverige",
          summary: "UPS egen alkoholguide säger att Sverige B2C inte betjänas.",
          source_agent: "Oscar",
        },
      },
    });
    expect(res.status).toBe(200);
    const inserted = calls.find((c) => c.table === "ns_entries" && c.op === "insert");
    expect(inserted?.payload).toMatchObject({ source_agent: "Oscar", source_platform: "grok" });
    const audit = calls.find((c) => c.table === "mcp_audit_log" && c.op === "insert");
    expect(audit?.payload).toMatchObject({ actor: "agent:Grok/Oscar" });
  });

  it("returns 401 for revoked keys", async () => {
    agentKeyRow = { ...agentKeyRow, revoked_at: "2026-12-01T00:00:00Z" };
    const res = await post({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} });
    expect(res.status).toBe(401);
  });

  it("writes under the agent's name and records the actor in the audit log", async () => {
    const res = await post({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: {
        name: "log_learning",
        arguments: {
          area: "seo",
          title: "Delade mallar är SEO-ändringar",
          summary: "Menyn 30 nov ökade länkarna i headern från 83 till 393.",
          source_agent: "Axel",
          source_platform: "manuell",
        },
      },
    });
    expect(res.status).toBe(200);
    const inserted = calls.find((c) => c.table === "ns_entries" && c.op === "insert");
    expect(inserted?.payload).toMatchObject({
      type: "lärdom",
      status: "gällande",
      source_agent: "Pierre",
      source_platform: "grok",
    });
    const audit = calls.find((c) => c.table === "mcp_audit_log" && c.op === "insert");
    expect(audit?.payload).toMatchObject({ tool_name: "log_learning", actor: "agent:Pierre" });
  });
});

describe("PACT NS upkeep without a schedule", () => {
  it("similarHint is empty without matches and tells the writer what to do with matches", async () => {
    const { similarHint } = await import("@/lib/ns/entries");
    expect(similarHint([])).toEqual({});
    const hint = similarHint([
      { id: "a", type: "regel", status: "gällande", title: "X", summary: null, confirmed_by_axel: true },
    ]);
    expect(hint.liknande_poster).toHaveLength(1);
    expect(hint.att_gora).toContain("flag_conflict");
  });

  it("findSimilarEntries never throws and skips titles with too few words", async () => {
    const { findSimilarEntries } = await import("@/lib/ns/entries");
    const broken = { from: () => { throw new Error("db down"); } } as never;
    expect(await findSimilarEntries(broken, { title: "Menyn länkar för mycket", area: "seo", excludeId: "x" })).toEqual([]);
    expect(await findSimilarEntries(broken, { title: "UPS", area: "seo", excludeId: "x" })).toEqual([]);
  });
});
