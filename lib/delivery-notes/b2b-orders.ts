import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { computeInvoiceGrandTotal } from "@/lib/invoice-total";
import {
  B2B_NAME_DASH,
  draftB2bOrderId,
  formatB2bBillToName,
  formatB2bLineDescription,
} from "@/lib/invoices/b2b-format";
import { getInvoice, updateInvoiceDraft, type SavedInvoice } from "@/lib/invoices/drafts";
import { savedInvoiceToInvoiceData } from "@/lib/invoices/present";
import { loadInvoiceSenderDefaults } from "@/lib/invoices/sender";
import { zodMessage } from "@/lib/invoices/schemas";
import type { InvoiceData } from "@/types/invoice";

const createB2bOrderSchema = z.object({
  invoice_id: z.string().uuid("Ogiltigt faktura-id"),
});

export type B2bOrderSummary = {
  id: string;
  order_id: string;
  order_date: string;
  customer_name: string;
  customer_email: string;
  total_cents: number;
  status: string;
  created_at: string;
  already_exists?: boolean;
};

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

function summaryOf(value: unknown, alreadyExists = false): B2bOrderSummary {
  const row = asRecord(value);
  if (!row) throw new Error("Ogiltig order");
  const id = readString(row, "id");
  const orderId = readString(row, "order_id");
  if (!id || !orderId) throw new Error("Ogiltig order");
  const total = row.total_cents;
  const totalCents = typeof total === "number" ? total : typeof total === "string" ? Number(total) : NaN;
  if (!Number.isFinite(totalCents)) throw new Error("Ogiltig ordersumma");
  return {
    id,
    order_id: orderId,
    order_date: readString(row, "order_date").slice(0, 10),
    customer_name: readString(row, "customer_name"),
    customer_email: readString(row, "customer_email"),
    total_cents: totalCents,
    status: readString(row, "status"),
    created_at: readString(row, "created_at"),
    ...(alreadyExists ? { already_exists: true } : {}),
  };
}

const ORDER_COLUMNS =
  "id, order_id, order_date, customer_name, customer_email, total_cents, status, created_at, invoice_id, invoice_data";

const updateB2bOrderSchema = z
  .object({
    id: z.string().uuid("Ogiltigt order-id"),
    customer_name: z.string().optional(),
    contact_name: z.string().optional(),
    customer_email: z.string().optional(),
    order_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
    status: z.string().optional(),
    reference: z.string().optional(),
    footer: z.string().optional(),
    lines: z
      .array(
        z.object({
          description: z.string().optional(),
          wine_id: z.string().uuid().optional(),
          vintage: z.string().nullable().optional(),
          quantity: z.number().positive(),
          unit_price_sek: z.number().nonnegative(),
        }).refine((line) => Boolean(line.wine_id) || Boolean(line.description?.trim()), "Varje rad behöver wine_id eller description"),
      )
      .optional(),
  })
  .refine(
    (value) =>
      value.customer_name !== undefined ||
      value.contact_name !== undefined ||
      value.customer_email !== undefined ||
      value.order_date !== undefined ||
      value.due_date !== undefined ||
      value.status !== undefined ||
      value.reference !== undefined ||
      value.footer !== undefined ||
      value.lines !== undefined,
    "Inga fält att uppdatera",
  );

async function orderInvoiceData(
  sb: SupabaseClient,
  invoice: SavedInvoice,
  sender: Awaited<ReturnType<typeof loadInvoiceSenderDefaults>> | null,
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

/**
 * Stores an invoice as an offline Dirty Wine order, the same list as Admin → Bookings → Dirty Wine → Ordrar.
 * A second call with the same invoice number returns the existing row.
 */
export async function createB2bOrderFromInvoice(
  sb: SupabaseClient,
  input: unknown,
  createdBy: string | null,
): Promise<B2bOrderSummary> {
  const parsed = createB2bOrderSchema.safeParse(input);
  if (!parsed.success) throw new Error(zodMessage(parsed.error));
  const invoice = await getInvoice(sb, parsed.data.invoice_id);
  if (!invoice) throw new Error("Fakturan hittades inte");
  if (invoice.status === "void") {
    throw new Error(
      invoice.invoice_number
        ? `Faktura ${invoice.invoice_number} är makulerad och kan inte bli en order`
        : "Fakturan är makulerad och kan inte bli en order",
    );
  }
  if (invoice.lines.length === 0) throw new Error("Fakturan saknar rader");

  const { data: linked, error: linkedError } = await sb
    .from("dirty_wine_orders")
    .select(ORDER_COLUMNS)
    .eq("invoice_id", invoice.id)
    .limit(1)
    .maybeSingle();
  assertNoError(linkedError);
  if (linked) return summaryOf(linked, true);

  const orderKey = invoice.invoice_number?.trim() || draftB2bOrderId(invoice.id);
  const { data: existing, error: existingError } = await sb
    .from("dirty_wine_orders")
    .select(ORDER_COLUMNS)
    .eq("order_id", orderKey)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  assertNoError(existingError);
  if (existing) return summaryOf(existing, true);

  const sender = invoice.sender_snapshot ? null : await loadInvoiceSenderDefaults(sb);
  const invoiceData = await orderInvoiceData(sb, invoice, sender);
  invoiceData.invoiceNumber = orderKey;
  const totalCents = Math.max(0, Math.round(invoice.total_ore));

  const { data, error } = await sb
    .from("dirty_wine_orders")
    .insert({
      order_type: "offline",
      order_id: orderKey,
      invoice_id: invoice.id,
      order_date: invoice.invoice_date ?? invoiceData.date,
      customer_name: invoiceData.toName.trim(),
      customer_email: invoiceData.toEmail.trim(),
      total_cents: totalCents,
      status: "Manuell faktura",
      invoice_data: invoiceData,
      created_by: createdBy,
    })
    .select(ORDER_COLUMNS)
    .single();
  assertNoError(error);
  const summary = summaryOf(data, false);

  try {
    const {
      bottlesFromInvoiceData,
      logB2bOrderCreated,
      resolveIsFirstB2bOrder,
    } = await import("@/lib/analytics/b2b-events");
    const isFirstOrder = await resolveIsFirstB2bOrder(sb, {
      recipientId: invoice.recipient_id,
      customerKey: invoiceData.toEmail.trim() || null,
      excludeOrderId: summary.id,
      excludeInvoiceId: invoice.id,
    });
    await logB2bOrderCreated({
      orderId: summary.order_id,
      invoiceId: invoice.id,
      orderType: "offline",
      bottles: bottlesFromInvoiceData(invoiceData),
      amountSek: totalCents / 100,
      recipientId: invoice.recipient_id,
      isFirstOrder,
      userId: createdBy,
    });
  } catch (e) {
    console.error("b2b_order_created (dirty_wine_orders):", e);
  }

  return summary;
}

export async function listB2bOrders(sb: SupabaseClient): Promise<B2bOrderSummary[]> {
  const { data, error } = await sb
    .from("dirty_wine_orders")
    .select(ORDER_COLUMNS)
    .order("created_at", { ascending: false })
    .limit(100);
  assertNoError(error);
  return (Array.isArray(data) ? data : []).map((row) => summaryOf(row));
}

export type B2bOrderDetail = B2bOrderSummary & {
  invoice_id: string | null;
  invoice_data: InvoiceData | null;
};

function detailOf(value: unknown): B2bOrderDetail {
  const summary = summaryOf(value);
  const row = asRecord(value);
  const invoiceId = row ? readString(row, "invoice_id") : "";
  const invoiceData = row?.invoice_data;
  return {
    ...summary,
    invoice_id: invoiceId || null,
    invoice_data:
      invoiceData && typeof invoiceData === "object" && !Array.isArray(invoiceData)
        ? (invoiceData as InvoiceData)
        : null,
  };
}

export async function getB2bOrder(sb: SupabaseClient, id: string): Promise<B2bOrderDetail | null> {
  const column = z.string().uuid().safeParse(id).success ? "id" : "order_id";
  const { data, error } = await sb
    .from("dirty_wine_orders")
    .select(ORDER_COLUMNS)
    .eq(column, id)
    .limit(1)
    .maybeSingle();
  assertNoError(error);
  if (!data) return null;
  return detailOf(data);
}

async function linkedInvoiceStatus(
  sb: SupabaseClient,
  invoiceId: string | null,
): Promise<string | null> {
  if (!invoiceId) return null;
  const invoice = await getInvoice(sb, invoiceId);
  return invoice?.status ?? null;
}

function invoiceIsIssued(status: string | null): boolean {
  return status === "issued" || status === "paid" || status === "void";
}

export async function updateB2bOrder(sb: SupabaseClient, input: unknown): Promise<B2bOrderDetail> {
  const parsed = updateB2bOrderSchema.safeParse(input);
  if (!parsed.success) throw new Error(zodMessage(parsed.error));
  const body = parsed.data;
  const current = await getB2bOrder(sb, body.id);
  if (!current) throw new Error("Ordern hittades inte");
  const invoiceStatus = await linkedInvoiceStatus(sb, current.invoice_id);
  const locked = invoiceIsIssued(invoiceStatus);
  const touchesFrozen =
    body.customer_name !== undefined ||
    body.contact_name !== undefined ||
    body.customer_email !== undefined ||
    body.order_date !== undefined ||
    body.due_date !== undefined ||
    body.lines !== undefined;
  if (locked && touchesFrozen) {
    throw new Error("Kopplad faktura är utfärdad och de här fälten kan inte ändras");
  }

  const invoiceData: InvoiceData = current.invoice_data
    ? { ...current.invoice_data, items: [...(current.invoice_data.items ?? [])] }
    : ({
        invoiceNumber: current.order_id,
        date: current.order_date,
        dueDate: current.order_date,
        toName: current.customer_name,
        toEmail: current.customer_email,
        items: [],
        footer: "",
        shipToSameAsBillTo: false,
        taxRate: 25,
        currency: "SEK",
      } as unknown as InvoiceData);

  if (body.customer_name !== undefined || body.contact_name !== undefined) {
    const rawCompany = body.customer_name ?? current.customer_name;
    const company = body.contact_name !== undefined ? rawCompany.split(B2B_NAME_DASH)[0] : rawCompany;
    invoiceData.toName =
      body.contact_name !== undefined
        ? formatB2bBillToName(company, body.contact_name)
        : company;
    invoiceData.toContactName = body.contact_name ?? invoiceData.toContactName ?? "";
  }
  if (body.customer_email !== undefined) invoiceData.toEmail = body.customer_email;
  if (body.order_date !== undefined) invoiceData.date = body.order_date;
  if (body.due_date !== undefined) invoiceData.dueDate = body.due_date ?? "";
  if (body.reference !== undefined) invoiceData.reference = body.reference;
  if (body.footer !== undefined) invoiceData.footer = body.footer;
  if (body.lines) {
    invoiceData.items = body.lines.map((line, index) => ({
      id: invoiceData.items[index]?.id ?? `${current.id}-${index + 1}`,
      description:
        line.description?.trim() ||
        invoiceData.items[index]?.description ||
        "",
      quantity: line.quantity,
      price: line.unit_price_sek,
      currency: invoiceData.currency || "SEK",
      exchangeRate: 1,
      discountType: "percentage" as const,
      discountValue: 0,
    }));
  }

  const totalCents = Math.max(0, Math.round(computeInvoiceGrandTotal(invoiceData) * 100));
  const { error } = await sb
    .from("dirty_wine_orders")
    .update({
      customer_name: invoiceData.toName.trim(),
      customer_email: (invoiceData.toEmail ?? "").trim(),
      order_date: invoiceData.date || current.order_date,
      status: body.status ?? current.status,
      total_cents: totalCents,
      invoice_data: invoiceData,
    })
    .eq("id", current.id);
  assertNoError(error);

  if (!locked && current.invoice_id && body.lines) {
    await updateInvoiceDraft(sb, {
      invoice_id: current.invoice_id,
      lines: body.lines.map((line) => ({
        wine_id: line.wine_id,
        description: line.description,
        quantity: line.quantity,
        unit_price_sek: line.unit_price_sek,
      })),
    });
  }

  const updated = await getB2bOrder(sb, current.id);
  if (!updated) throw new Error("Ordern hittades inte efter uppdatering");
  return updated;
}

export async function deleteB2bOrder(sb: SupabaseClient, id: string): Promise<{ id: string }> {
  const current = await getB2bOrder(sb, id);
  if (!current) throw new Error("Ordern hittades inte");
  const invoiceStatus = await linkedInvoiceStatus(sb, current.invoice_id);
  if (invoiceIsIssued(invoiceStatus)) {
    throw new Error("Ordern kan inte tas bort eftersom den kopplade fakturan är utfärdad");
  }
  const { error } = await sb.from("dirty_wine_orders").delete().eq("id", current.id);
  assertNoError(error);
  return { id: current.id };
}
