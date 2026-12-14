import type { SupabaseClient } from "@supabase/supabase-js";
import { getInvoice, type SavedInvoice } from "@/lib/invoices/drafts";

export type InvoiceStockAllocation = {
  id: string;
  invoiceLineId: string | null;
  wineId: string;
  quantity: number;
  vintage: string | null;
  restored: boolean;
  palletName: string;
};

export type InvoiceStockExemption = {
  wineId: string;
  quantity: number;
  reason: string;
  wineLabel: string;
};

export type InvoiceLinkedOrder = {
  id: string;
  orderId: string;
  status: string;
};

export type InvoiceOverview = {
  invoice: SavedInvoice;
  allocations: InvoiceStockAllocation[];
  exemptions: InvoiceStockExemption[];
  order: InvoiceLinkedOrder | null;
};

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value;
}

function one(value: unknown): Record<string, unknown> | null {
  if (Array.isArray(value)) return asRecord(value[0]);
  return asRecord(value);
}

function readString(record: Record<string, unknown> | null, key: string): string {
  const value = record?.[key];
  return typeof value === "string" ? value : "";
}

function wineLabel(row: Record<string, unknown> | null): string {
  const wine = one(row?.wines);
  const producer = one(wine?.producers);
  const name = readString(wine, "wine_name") || "Vin";
  const vintage = readString(wine, "vintage");
  const producerName = readString(producer, "name");
  return [name, vintage].filter(Boolean).join(" ") + (producerName ? ` – ${producerName}` : "");
}

export async function getInvoiceOverview(
  sb: SupabaseClient,
  invoiceId: string,
): Promise<InvoiceOverview | null> {
  const [invoice, allocationsRes, exemptionsRes, orderRes] = await Promise.all([
    getInvoice(sb, invoiceId),
    sb
      .from("b2b_invoice_stock_allocations")
      .select(
        "id, invoice_line_id, wine_id, quantity, vintage, restored_at, b2b_pallet_shipment_items(b2b_pallet_shipments(name))",
      )
      .eq("invoice_id", invoiceId),
    sb
      .from("b2b_invoice_stock_exemptions")
      .select("wine_id, quantity, reason, wines(wine_name, vintage, producers(name))")
      .eq("invoice_id", invoiceId),
    sb
      .from("dirty_wine_orders")
      .select("id, order_id, status")
      .eq("invoice_id", invoiceId)
      .limit(1)
      .maybeSingle(),
  ]);
  if (!invoice) return null;

  if (allocationsRes.error) throw new Error(allocationsRes.error.message);
  if (exemptionsRes.error) throw new Error(exemptionsRes.error.message);
  if (orderRes.error) throw new Error(orderRes.error.message);

  const allocations: InvoiceStockAllocation[] = (allocationsRes.data ?? []).flatMap((row) => {
    const record = asRecord(row);
    if (!record || typeof record.id !== "string") return [];
    const item = one(record.b2b_pallet_shipment_items);
    const shipment = one(item?.b2b_pallet_shipments);
    const quantity = typeof record.quantity === "number" ? record.quantity : Number(record.quantity);
    if (!Number.isFinite(quantity)) return [];
    return [
      {
        id: record.id,
        invoiceLineId: typeof record.invoice_line_id === "string" ? record.invoice_line_id : null,
        wineId: typeof record.wine_id === "string" ? record.wine_id : "",
        quantity,
        vintage: typeof record.vintage === "string" ? record.vintage : null,
        restored: record.restored_at != null,
        palletName: readString(shipment, "name") || "Pall",
      },
    ];
  });

  const exemptions: InvoiceStockExemption[] = (exemptionsRes.data ?? []).flatMap((row) => {
    const record = asRecord(row);
    if (!record || typeof record.wine_id !== "string") return [];
    const quantity = typeof record.quantity === "number" ? record.quantity : Number(record.quantity);
    if (!Number.isFinite(quantity)) return [];
    return [
      {
        wineId: record.wine_id,
        quantity,
        reason: readString(record, "reason"),
        wineLabel: wineLabel(record),
      },
    ];
  });

  const orderRow = asRecord(orderRes.data);
  const order: InvoiceLinkedOrder | null =
    orderRow && typeof orderRow.id === "string" && typeof orderRow.order_id === "string"
      ? {
          id: orderRow.id,
          orderId: orderRow.order_id,
          status: typeof orderRow.status === "string" ? orderRow.status : "",
        }
      : null;

  return { invoice, allocations, exemptions, order };
}
