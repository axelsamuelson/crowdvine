import type { SupabaseClient } from "@supabase/supabase-js";
import { formatB2bLineDescription } from "@/lib/invoices/b2b-format";
import type { SavedInvoice } from "@/lib/invoices/drafts";
import { savedInvoiceToInvoiceData } from "@/lib/invoices/present";
import type { InvoiceSenderDefaults } from "@/lib/invoices/sender";
import type { InvoiceData } from "@/types/invoice";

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
 * Invoice payload stored on a Dirty Wine order.
 * create_b2b_order and draft/issue sync both use this, so items, the
 * "Vin årgång – Producent" line, amountsOre and the customer block stay aligned.
 */
export async function buildB2bOrderInvoiceData(
  sb: SupabaseClient,
  invoice: SavedInvoice,
  sender: InvoiceSenderDefaults | null,
): Promise<InvoiceData> {
  const invoiceData = savedInvoiceToInvoiceData(invoice, sender);
  const wineIds = [...new Set(invoice.lines.flatMap((line) => (line.wine_id ? [line.wine_id] : [])))];
  if (wineIds.length === 0) return invoiceData;

  const { data, error } = await sb
    .from("wines")
    .select("id, wine_name, vintage, producer_id")
    .in("id", wineIds);
  assertNoError(error);
  const wines = new Map<string, { wine_name: string; vintage: string | null; producer_id: string | null }>();
  for (const row of Array.isArray(data) ? data : []) {
    const record = asRecord(row);
    if (!record) continue;
    const id = readString(record, "id");
    if (!id) continue;
    const vintage = record.vintage;
    wines.set(id, {
      wine_name: readString(record, "wine_name"),
      vintage: typeof vintage === "string" ? vintage : null,
      producer_id: typeof record.producer_id === "string" ? record.producer_id : null,
    });
  }
  const producerIds = [...new Set([...wines.values()].flatMap((wine) => (wine.producer_id ? [wine.producer_id] : [])))];
  const producers = new Map<string, string>();
  if (producerIds.length > 0) {
    const { data: producerRows, error: producerError } = await sb
      .from("producers")
      .select("id, name")
      .in("id", producerIds);
    assertNoError(producerError);
    for (const row of Array.isArray(producerRows) ? producerRows : []) {
      const record = asRecord(row);
      if (!record) continue;
      const id = readString(record, "id");
      const name = readString(record, "name");
      if (id && name) producers.set(id, name);
    }
  }

  invoiceData.items = invoiceData.items.map((item, index) => {
    const line = invoice.lines[index];
    if (!line?.wine_id) return item;
    const wine = wines.get(line.wine_id);
    if (!wine) return item;
    const vintage = line.vintage || wine.vintage;
    return {
      ...item,
      description: formatB2bLineDescription(
        wine.wine_name,
        vintage,
        wine.producer_id ? producers.get(wine.producer_id) : null,
      ),
    };
  });
  return invoiceData;
}
