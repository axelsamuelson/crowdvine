import { AsyncLocalStorage } from "node:async_hooks";

/**
 * Who is calling the MCP server in the current request.
 *
 * Set once per request in handleMcpRequest and read by the audit log and the
 * PACT NS tools. Agent-key sessions carry the agent's registered name, so a bot
 * cannot write knowledge under another agent's name.
 */
export type McpActor = {
  /** Stable label for mcp_audit_log.actor, e.g. "agent:Pierre", "api_key", "oauth:auth0|123". */
  label: string;
  /** Registered agent name when the caller used a per-agent key, else null. */
  agentName: string | null;
  /** Platform of the per-agent key (grok, claude, cursor, …), else null. */
  agentPlatform: string | null;
  /**
   * Shared platform key: the caller names the agent per write (validated
   * against ops_agents), and `label` is updated to agent:<key>/<agent>.
   */
  sharedKey?: boolean;
};

const storage = new AsyncLocalStorage<McpActor>();

export function runWithMcpActor<T>(actor: McpActor, fn: () => T): T {
  return storage.run(actor, fn);
}

export function getMcpActor(): McpActor | null {
  return storage.getStore() ?? null;
}
