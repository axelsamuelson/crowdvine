/**
 * PACT NS: create, list or revoke per-agent MCP keys.
 *
 *   pnpm tsx scripts/ns-agent-key.ts create --agent Pierre --platform grok [--scopes ns:read,ns:write] [--note "..."]
 *   pnpm tsx scripts/ns-agent-key.ts create --agent Grok --platform grok --shared   (one key for all bots on a platform)
 *   pnpm tsx scripts/ns-agent-key.ts list
 *   pnpm tsx scripts/ns-agent-key.ts revoke --id <uuid>
 *
 * The key is printed ONCE on create and never stored. Give it to the agent as a
 * secret (Authorization: Bearer pns_…). Only the SHA-256 hash is saved.
 * Default scopes: ns:read, ns:write (knowledge, Fråga Axel, agent log). Add
 * mcp:read / mcp:write only when the agent needs the rest of PACT MCP.
 */
import { resolve } from "node:path";
import * as dotenv from "dotenv";
import { generateAgentKey, parseScopes } from "@/lib/mcp/auth/agent-keys";
import { NS_PLATFORMS } from "@/lib/ns/constants";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

dotenv.config({ path: resolve(process.cwd(), ".env.local") });

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main() {
  const cmd = process.argv[2];
  const sb = getSupabaseAdmin();

  if (cmd === "create") {
    const agent = arg("agent")?.trim();
    const platform = arg("platform")?.trim();
    if (!agent || !platform || !(NS_PLATFORMS as readonly string[]).includes(platform)) {
      throw new Error(`--agent and --platform (${NS_PLATFORMS.join(", ")}) are required`);
    }
    const scopes = [...parseScopes((arg("scopes") ?? "ns:read,ns:write").split(","))];
    if (scopes.length === 0) throw new Error("No valid scopes");

    const { data: opsAgent } = await sb
      .from("ops_agents")
      .select("id")
      .ilike("name", agent)
      .maybeSingle();

    const { key, hash, prefix } = generateAgentKey();
    const { data, error } = await sb
      .from("ns_agent_keys")
      .insert({
        agent_name: agent,
        ops_agent_id: opsAgent?.id ?? null,
        platform,
        key_hash: hash,
        key_prefix: prefix,
        scopes,
        note: arg("note") ?? null,
        shared: process.argv.includes("--shared"),
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);

    console.log(`Agent key for ${agent} (${platform}), scopes ${scopes.join(", ")}`);
    console.log(`id: ${data.id}${opsAgent ? "" : "  (no matching ops_agents row)"}`);
    console.log("");
    console.log(key);
    console.log("");
    console.log("Shown once. Store it as a secret in the agent; it cannot be recovered.");
    return;
  }

  if (cmd === "list") {
    const { data, error } = await sb
      .from("ns_agent_keys")
      .select("id, agent_name, platform, key_prefix, scopes, shared, created_at, last_used_at, revoked_at")
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    console.table(data);
    return;
  }

  if (cmd === "revoke") {
    const id = arg("id");
    if (!id) throw new Error("--id is required");
    const { error } = await sb
      .from("ns_agent_keys")
      .update({ revoked_at: new Date().toISOString() })
      .eq("id", id);
    if (error) throw new Error(error.message);
    console.log(`Revoked ${id}`);
    return;
  }

  throw new Error("Usage: create | list | revoke (see header)");
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
