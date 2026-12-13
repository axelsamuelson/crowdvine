import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { getMcpSupabase } from "./utils/supabase";
import { registerGoalTools } from "./tools/goals";
import { registerObjectiveTools } from "./tools/objectives";
import { registerProjectTools } from "./tools/projects";
import { registerTaskTools } from "./tools/tasks";
import { registerMetricsTools } from "./tools/metrics";
import { registerCatalogTools } from "./tools/catalog";
import { registerPalletTools } from "./tools/pallets";
import { registerLagerFraktReadTools } from "./tools/lager-frakt";
import { registerLagerFraktWriteTools } from "./tools/lager-frakt-writes";
import { registerGscTools } from "./tools/gsc";
import { registerSystembolagetTools } from "./tools/systembolaget";
import { registerTop100Tools } from "./tools/top-100";
import { registerInvoiceTools } from "./tools/invoices";
import { registerDeliveryNoteTools } from "./tools/delivery-notes";

export type CreatePactMcpServerOptions = {
  /**
   * When set, only register tools in this allowlist (read-only API key sessions).
   * `tools/list` then exposes only those tools.
   */
  toolAllowlist?: ReadonlySet<string>;
};

export function createPactMcpServer(
  opts?: CreatePactMcpServerOptions,
): McpServer {
  const allowlist = opts?.toolAllowlist;
  const sb = getMcpSupabase();
  const server = new McpServer({
    name: "pact-okr",
    version: "1.0.0",
  });

  if (allowlist) {
    registerGscTools(server, { allowlist });
    return server;
  }

  registerGoalTools(server, sb);
  registerObjectiveTools(server, sb);
  registerProjectTools(server, sb);
  registerTaskTools(server, sb);
  registerMetricsTools(server, sb);
  registerCatalogTools(server, sb);
  registerPalletTools(server, sb);
  registerLagerFraktReadTools(server, sb);
  registerLagerFraktWriteTools(server, sb);
  registerGscTools(server);
  registerSystembolagetTools(server, sb);
  registerTop100Tools(server);
  // issue_invoice assigns the legal number. send_invoice emails that PDF.
  // mark_invoice_paid / unmark_invoice_paid record payment. Void stays in admin.
  registerInvoiceTools(server, sb);
  registerDeliveryNoteTools(server, sb);

  return server;
}
