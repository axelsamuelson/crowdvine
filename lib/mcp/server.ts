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
import { registerNsTools } from "./tools/ns";

export type CreatePactMcpServerOptions = {
  /**
   * When set, only register tools in this allowlist (read-only API key sessions).
   * `tools/list` then exposes only those tools.
   */
  toolAllowlist?: ReadonlySet<string>;
  /**
   * When set, only tools for which this returns true are registered
   * (per-agent PACT NS keys). `tools/list` then exposes only those tools.
   */
  toolFilter?: (toolName: string) => boolean;
};

/** Wrap a server so registerTool skips tools the filter rejects. */
function withToolFilter(
  server: McpServer,
  filter: (toolName: string) => boolean,
): McpServer {
  return new Proxy(server, {
    get(target, prop, receiver) {
      if (prop === "registerTool") {
        return (name: string, ...rest: unknown[]) =>
          filter(name)
            ? (target.registerTool as (...a: unknown[]) => unknown)(name, ...rest)
            : undefined;
      }
      const value = Reflect.get(target, prop, receiver);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}

export function createPactMcpServer(
  opts?: CreatePactMcpServerOptions,
): McpServer {
  const allowlist = opts?.toolAllowlist;
  const sb = getMcpSupabase();
  const base = new McpServer({
    name: "pact-okr",
    version: "1.0.0",
  });

  if (allowlist) {
    registerGscTools(base, { allowlist });
    return base;
  }

  const server = opts?.toolFilter ? withToolFilter(base, opts.toolFilter) : base;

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
  // PACT NS (Nerve System): shared knowledge, Fråga Axel and the agent log.
  registerNsTools(server, sb);

  return base;
}
