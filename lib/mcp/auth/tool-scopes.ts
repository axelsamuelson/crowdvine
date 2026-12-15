/**
 * Mutating MCP tools require `mcp:write`. Everything else requires `mcp:read`
 * (or `mcp:write`, which implies read access for authorization checks).
 */
const WRITE_TOOLS = new Set<string>([
  "create_goal",
  "update_goal",
  "delete_goal",
  "create_objective",
  "update_objective",
  "delete_objective",
  "create_project",
  "update_project",
  "delete_project",
  "create_task",
  "update_task",
  "delete_task",
  "batch_create_tasks",
  "batch_update_task_sort",
  "create_subtask",
  "set_subtask_done",
  "create_producer",
  "update_producer",
  "create_wine",
  "update_wine",
  "create_b2b_pallet",
  "add_wine_to_b2b_pallet",
  "update_b2b_pallet_item",
  "update_b2b_pallet",
  "delete_b2b_pallet",
  "update_b2b_producer_status",
  "replace_b2b_producer_wines",
  "create_b2b_share_link",
  "create_b2b_producer_share_link",
  "create_geo_zone",
  "update_geo_zone",
  "delete_geo_zone",
  "create_shipping_region",
  "update_shipping_region",
  "delete_shipping_region",
  "create_pickup_zone",
  "update_pickup_zone",
  "delete_pickup_zone",
  "create_customer_shipping_rate",
  "update_customer_shipping_rate",
  "create_freight_catalogue_entry",
  "update_freight_catalogue_entry",
  "create_pallet",
  "update_pallet",
  "delete_pallet",
  "select_pallet_freight_quote",
  "add_curated_wine",
  "update_curated_wine",
  "create_invoice_recipient",
  "add_invoice_recipient_contact",
  "update_invoice_recipient_contact",
  "create_invoice_draft",
  "update_invoice_draft",
  "issue_invoice",
  "mark_invoice_paid",
  "unmark_invoice_paid",
  "send_invoice",
  "mark_invoice_sent",
  "create_delivery_note",
  "create_b2b_order",
  "update_b2b_order",
  "delete_b2b_order",
  // PACT NS (Nerve System)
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

/** @returns true if the tool mutates data and needs mcp:write */
export function toolRequiresWriteScope(toolName: string): boolean {
  return WRITE_TOOLS.has(toolName);
}

export function tokenAllowsRead(scopes: Set<string>): boolean {
  return scopes.has("mcp:read") || scopes.has("mcp:write");
}

export function tokenAllowsWrite(scopes: Set<string>): boolean {
  return scopes.has("mcp:write");
}
