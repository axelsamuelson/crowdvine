import type { SupabaseClient } from "@supabase/supabase-js";
import { draftB2bOrderId } from "@/lib/invoices/b2b-format";
import { buildB2bOrderInvoiceData } from "@/lib/invoices/b2b-order-invoice-data";
import type { SavedInvoice } from "@/lib/invoices/drafts";
import { loadInvoiceSenderDefaults } from "@/lib/invoices/sender";
import type { InvoiceData } from "@/types/invoice";

/** Historical rows whose order_id must stay as printed. */
const UNTOUCHED_ORDER_IDS = new Set(["INV-5488", "INV-6213"]);

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value;
}

function readString(record: Record<string, unknown>, key: string): string {
  const value = record[key];
  return typeof value === "string" ? value : "";
}

function assertNoError(error: { message: string } | null): void {
  if (error) throw new Error(error.message);
}

/**
 * Rebuild the dirty_wine_orders row that points at this invoice.
 * Draft edits refresh items, line text, amountsOre, total_cents and the customer.
 * Issuing does the same from the issued invoice, then sets order_id to YYYY-NNN.
 * Issued, paid and void invoices are left alone unless this is the issue step.
 */
export async function syncLinkedB2bOrderFromInvoice(
  sb: SupabaseClient,
  invoice: SavedInvoice,
  options?: { assignIssuedOrderId?: boolean },
): Promise<void> {
  const assignIssuedOrderId = options?.assignIssuedOrderId === true;
  if (assignIssuedOrderId && invoice.status === "draft") {
    throw new Error("Fakturan är fortfarande ett utkast");
  }
  if (!assignIssuedOrderId && invoice.status !== "draft") return;

  const { data, error } = await sb
    .from("dirty_wine_orders")
    .select("id, order_id, invoice_data")
    .eq("invoice_id", invoice.id)
    .limit(1)
    .maybeSingle();
  assertNoError(error);
  const row = asRecord(data);
  if (!row) return;

  const orderRowId = readString(row, "id");
  if (!orderRowId) throw new Error("Ogiltig order");
  const currentOrderId = readString(row, "order_id") || draftB2bOrderId(invoice.id);
  if (UNTOUCHED_ORDER_IDS.has(currentOrderId)) return;

  const issuedNumber = assignIssuedOrderId ? invoice.invoice_number?.trim() ?? "" : "";
  if (assignIssuedOrderId && !issuedNumber) {
    throw new Error("Utfärdad faktura saknar fakturanummer");
  }

  const sender = invoice.sender_snapshot ? null : await loadInvoiceSenderDefaults(sb);
  const built = await buildB2bOrderInvoiceData(sb, invoice, sender);
  const invoiceNumber = issuedNumber || currentOrderId;
  const previous = asRecord(row.invoice_data);
  const invoiceData: InvoiceData = {
    ...(previous ? (previous as unknown as InvoiceData) : built),
    ...built,
    invoiceNumber,
  };
  // Drafts have no invoice date yet. Keep the order's own date, reference and footer.
  if (!assignIssuedOrderId && previous) {
    const date = previous.date;
    const dueDate = previous.dueDate;
    const reference = previous.reference;
    const footer = previous.footer;
    if (typeof date === "string" && date) invoiceData.date = date;
    if (typeof dueDate === "string") invoiceData.dueDate = dueDate;
    if (typeof reference === "string") invoiceData.reference = reference;
    if (typeof footer === "string" && footer) invoiceData.footer = footer;
  }

  const { error: contentError } = await sb
    .from("dirty_wine_orders")
    .update({
      customer_name: built.toName.trim(),
      customer_email: built.toEmail.trim(),
      total_cents: Math.max(0, Math.round(invoice.total_ore)),
      invoice_data: invoiceData,
    })
    .eq("id", orderRowId);
  assertNoError(contentError);

  if (!issuedNumber) return;

  const { error: numberError } = await sb
    .from("dirty_wine_orders")
    .update({ order_id: issuedNumber })
    .eq("id", orderRowId);
  assertNoError(numberError);
}
