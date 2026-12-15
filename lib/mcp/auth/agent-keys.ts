import { createHash, randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { NS_SCOPES, type NsScope } from "@/lib/ns/constants";
import { toolRequiresWriteScope } from "./tool-scopes";

/**
 * Per-agent MCP keys (PACT NS). One key per bot, stored as a SHA-256 hash in
 * ns_agent_keys, sent as `Authorization: Bearer pns_…`. The registered agent
 * name becomes the actor in mcp_audit_log and the author of NS entries.
 */
export const AGENT_KEY_PREFIX = "pns_";

/** PACT NS tools. Kept here so scope checks and registration agree. */
export const NS_READ_TOOLS: ReadonlySet<string> = new Set([
  "get_area_brief",
  "search_knowledge",
  "get_entry",
  "list_entries",
]);

export const NS_WRITE_TOOLS: ReadonlySet<string> = new Set([
  "log_learning",
  "log_decision",
  "add_source",
  "propose_rule",
  "update_entry",
  "flag_conflict",
  "set_area_brief",
  "log_agent_action",
  "ask_axel",
]);

export type AgentKeyRecord = {
  id: string;
  agentName: string;
  platform: string;
  scopes: Set<NsScope>;
  /** One key for several agents on the same platform (e.g. all Grok bots). */
  shared: boolean;
};

export function isAgentKey(token: string): boolean {
  return token.startsWith(AGENT_KEY_PREFIX) && token.length >= AGENT_KEY_PREFIX.length + 32;
}

export function hashAgentKey(key: string): string {
  return createHash("sha256").update(key, "utf8").digest("hex");
}

export function generateAgentKey(): { key: string; hash: string; prefix: string } {
  const key = `${AGENT_KEY_PREFIX}${randomBytes(32).toString("base64url")}`;
  return { key, hash: hashAgentKey(key), prefix: key.slice(0, 10) };
}

export function parseScopes(raw: unknown): Set<NsScope> {
  const out = new Set<NsScope>();
  if (!Array.isArray(raw)) return out;
  for (const s of raw) {
    if ((NS_SCOPES as readonly string[]).includes(s)) out.add(s as NsScope);
  }
  return out;
}

/**
 * Which tools an agent key may call.
 * ns:read → NS read tools, ns:write → NS write tools (incl. ask_axel, log_agent_action),
 * mcp:read / mcp:write → the rest of the PACT MCP surface.
 */
export function agentKeyAllowsTool(scopes: Set<NsScope>, toolName: string): boolean {
  if (NS_READ_TOOLS.has(toolName)) return scopes.has("ns:read") || scopes.has("ns:write");
  if (NS_WRITE_TOOLS.has(toolName)) return scopes.has("ns:write");
  if (toolRequiresWriteScope(toolName)) return scopes.has("mcp:write");
  return scopes.has("mcp:read") || scopes.has("mcp:write");
}

export async function lookupAgentKey(
  sb: SupabaseClient,
  key: string,
): Promise<AgentKeyRecord | null> {
  const { data, error } = await sb
    .from("ns_agent_keys")
    .select("id, agent_name, platform, scopes, shared, revoked_at")
    .eq("key_hash", hashAgentKey(key))
    .maybeSingle();
  if (error || !data || data.revoked_at) return null;

  // Best effort; never block the request on bookkeeping.
  void sb
    .from("ns_agent_keys")
    .update({ last_used_at: new Date().toISOString() })
    .eq("id", data.id)
    .then(
      () => undefined,
      () => undefined,
    );

  return {
    id: String(data.id),
    agentName: String(data.agent_name),
    platform: String(data.platform),
    scopes: parseScopes(data.scopes),
    shared: data.shared === true,
  };
}

type JsonRpcish = {
  method?: string;
  params?: { name?: string; [key: string]: unknown };
};

function asRpcList(body: unknown): JsonRpcish[] {
  if (Array.isArray(body)) {
    return body.filter((x) => x && typeof x === "object") as JsonRpcish[];
  }
  if (body && typeof body === "object" && "method" in body) {
    return [body as JsonRpcish];
  }
  return [];
}

/** 403 before the transport when an agent calls a tool outside its scopes. */
export function checkJsonRpcAgentScopes(
  body: unknown,
  scopes: Set<NsScope>,
): { ok: true } | { ok: false; message: string } {
  for (const msg of asRpcList(body)) {
    if (msg.method !== "tools/call") continue;
    const name = msg.params?.name;
    if (typeof name !== "string") continue;
    if (!agentKeyAllowsTool(scopes, name)) {
      return {
        ok: false,
        message: `Tool "${name}" is not allowed for this agent key (scopes: ${[...scopes].join(", ") || "none"})`,
      };
    }
  }
  return { ok: true };
}
