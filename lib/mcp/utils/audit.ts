import type { SupabaseClient } from "@supabase/supabase-js";
import { getMcpActor } from "./actor-context";

export type McpAuditStates = {
  before?: unknown;
  after?: unknown;
};

export async function logMcpAudit(
  sb: SupabaseClient,
  toolName: string,
  parameters: Record<string, unknown> | undefined,
  resultStatus: "success" | "error",
  errorMessage?: string,
  states?: McpAuditStates,
): Promise<void> {
  const row = {
    tool_name: toolName,
    parameters: parameters ?? null,
    result_status: resultStatus,
    error_message: errorMessage ?? null,
    before_state: states?.before ?? null,
    after_state: states?.after ?? null,
  };
  const actor = getMcpActor()?.label ?? null;
  try {
    const { error } = await sb
      .from("mcp_audit_log")
      .insert(actor ? { ...row, actor } : row);
    // Env without migration 333 (no actor column): keep the audit row anyway.
    if (error && actor) {
      await sb.from("mcp_audit_log").insert(row);
    }
  } catch {
    // Avoid breaking MCP flow if audit table/columns are missing in an old env
  }
}
