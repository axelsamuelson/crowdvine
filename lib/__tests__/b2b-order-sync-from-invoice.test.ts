import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  formatB2bBillToName,
  formatB2bLineDescription,
} from "@/lib/invoices/b2b-format";

vi.mock("@/lib/analytics/b2b-events", () => ({
  logB2bQuoteSent: vi.fn(async () => undefined),
  sumBottleQuantities: (lines: { quantity: number }[]) =>
    lines.reduce((sum, line) => sum + line.quantity, 0),
  wineIdsFromLines: (lines: { wine_id: string | null }[]) =>
    lines.flatMap((line) => (line.wine_id ? [line.wine_id] : [])),
}));

import { issueInvoice, updateInvoiceDraft } from "@/lib/invoices/drafts";
import { markInvoicePaid, unmarkInvoicePaid } from "@/lib/invoices/payment";
import { markInvoiceSent } from "@/lib/invoices/send";
import { invoiceOrderStatusLabel, stockholmToday } from "@/lib/invoices/status";

const INVOICE_ID = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const WINE_ID = "bbbbbbbb-cccc-4ddd-8eee-ffffffffffff";
const PRODUCER_ID = "cccccccc-dddd-4eee-8fff-000000000002";
const ORDER_ROW_ID = "dddddddd-eeee-4fff-8000-111111111111";
const LINE_ID = "eeeeeeee-ffff-4000-8000-222222222222";
const RECIPIENT_ID = "11111111-2222-4333-8444-555555555555";

const NEW_DESCRIPTION = formatB2bLineDescription("Gemme", "2024", "Peira Levada");
const NEW_CUSTOMER = formatB2bBillToName("Bar Nacka", "Kim");
const NEW_TOTALS = { subtotal: 72600, vat: 18150, total: 90750 };

type OrderUpdate = { payload: Record<string, unknown>; id: unknown };

function invoiceRow(overrides: Record<string, unknown> = {}) {
  return {
    id: INVOICE_ID,
    invoice_number: null,
    status: "draft",
    recipient_id: RECIPIENT_ID,
    recipient_snapshot: null,
    sender_snapshot: { company_name: "Dirty Wine" },
    ship_to: null,
    invoice_date: null,
    delivery_date: null,
    payment_terms_days: 30,
    due_date: null,
    currency: "SEK",
    subtotal_ore: 75600,
    vat_ore: 18900,
    total_ore: 94500,
    notes: null,
    created_via: "mcp",
    created_at: "2026-09-01T00:00:00.000Z",
    updated_at: "2026-09-01T00:00:00.000Z",
    issued_at: null,
    invoice_lines: [
      {
        id: LINE_ID,
        invoice_id: INVOICE_ID,
        position: 1,
        wine_id: WINE_ID,
        description: "Gemme 2023 – Peira Levada",
        vintage: "2023",
        quantity: 6,
        unit_price_ore: 12600,
        vat_rate: 25,
        line_total_ore: 75600,
      },
    ],
    invoice_recipients: {
      company_name: "Gammal Kund AB",
      org_number: "",
      email: "old@example.com",
      address: "Gatan 1",
      postal_code: "11122",
      city: "Stockholm",
      invoice_recipient_contacts: [
        {
          name: "Gammal",
          email: null,
          phone: null,
          title: null,
          is_primary: true,
        },
      ],
    },
    ...overrides,
  };
}

function updatedInvoice() {
  return invoiceRow({
    subtotal_ore: NEW_TOTALS.subtotal,
    vat_ore: NEW_TOTALS.vat,
    total_ore: NEW_TOTALS.total,
    invoice_lines: [
      {
        id: LINE_ID,
        invoice_id: INVOICE_ID,
        position: 1,
        wine_id: WINE_ID,
        description: NEW_DESCRIPTION,
        vintage: "2024",
        quantity: 6,
        unit_price_ore: 12100,
        vat_rate: 25,
        line_total_ore: NEW_TOTALS.subtotal,
      },
    ],
    invoice_recipients: {
      company_name: "Bar Nacka",
      org_number: "",
      email: "bar@example.com",
      address: "Kajen 1",
      postal_code: "11122",
      city: "Stockholm",
      invoice_recipient_contacts: [
        {
          name: "Kim",
          email: "kim@example.com",
          phone: null,
          title: null,
          is_primary: true,
        },
      ],
    },
  });
}

function staleOrder() {
  return {
    id: ORDER_ROW_ID,
    order_id: "utkast-aaaaaaaa",
    invoice_data: {
      invoiceNumber: "utkast-aaaaaaaa",
      date: "2026-09-01",
      dueDate: "2026-10-01",
      reference: "PO-1",
      footer: "Tack",
      toName: "Gammal Kund AB – Gammal",
      toEmail: "old@example.com",
      currency: "SEK",
      taxRate: 25,
      items: [
        {
          id: LINE_ID,
          description: "Gemme 2023 – Peira Levada",
          quantity: 6,
          price: 126,
          currency: "SEK",
          exchangeRate: 1,
          discountType: "percentage",
          discountValue: 0,
        },
      ],
      amountsOre: { subtotal: 75600, vat: 18900, total: 94500 },
    },
  };
}

function makeSb(options: {
  invoices: () => { data: unknown; error: null };
  order?: () => { data: unknown; error: null };
  onOrderUpdate: (update: OrderUpdate) => void;
  onRpc?: (fn: string, args: unknown) => void;
}): SupabaseClient {
  return {
    from(table: string) {
      let op: "select" | "update" = "select";
      let payload: unknown;
      const filters: { column: string; value: unknown }[] = [];
      const query: Record<string, unknown> = {};
      const chain = () => query;
      const resolve = () => {
        if (table === "invoices") {
          if (op === "update") return { data: null, error: null };
          return options.invoices();
        }
        if (table === "wines") {
          return {
            data: [
              {
                id: WINE_ID,
                wine_name: "Gemme",
                vintage: "2024",
                producer_id: PRODUCER_ID,
              },
            ],
            error: null,
          };
        }
        if (table === "producers") {
          return { data: [{ id: PRODUCER_ID, name: "Peira Levada" }], error: null };
        }
        if (table === "b2b_pallet_shipment_items") {
          return { data: [], error: null };
        }
        if (table === "dirty_wine_orders") {
          if (op === "update") {
            options.onOrderUpdate({
              payload: payload as Record<string, unknown>,
              id: filters.find((filter) => filter.column === "id")?.value,
            });
            return { data: null, error: null };
          }
          return options.order ? options.order() : { data: null, error: null };
        }
        throw new Error(`unexpected ${op} ${table}`);
      };
      Object.assign(query, {
        select: chain,
        update: (value: unknown) => {
          op = "update";
          payload = value;
          return query;
        },
        eq: (column: string, value: unknown) => {
          filters.push({ column, value });
          return query;
        },
        in: chain,
        order: chain,
        limit: chain,
        maybeSingle: async () => resolve(),
        single: async () => resolve(),
        then: (
          onFulfilled: (value: { data: unknown; error: null }) => unknown,
          onRejected?: (reason: unknown) => unknown,
        ) => Promise.resolve(resolve()).then(onFulfilled, onRejected),
      });
      return query;
    },
    rpc: async (fn: string, args: unknown) => {
      options.onRpc?.(fn, args);
      return { data: null, error: null };
    },
  } as unknown as SupabaseClient;
}

describe("migration 330 issue order", () => {
  it("assigns the number and order_id before pallet stock and status issued", () => {
    const sql = readFileSync(
      new URL("../../migrations/330_b2b_order_sync_on_invoice_issue.sql", import.meta.url),
      "utf8",
    );
    const orderId = sql.indexOf("UPDATE dirty_wine_orders");
    const stock = sql.indexOf("UPDATE b2b_pallet_shipment_items");
    const status = sql.indexOf("status = 'issued'");
    expect(orderId).toBeGreaterThan(0);
    expect(stock).toBeGreaterThan(orderId);
    expect(status).toBeGreaterThan(stock);
    const shortage = sql.indexOf("Otillräckligt B2B-lager");
    expect(shortage).toBeGreaterThan(0);
    expect(shortage).toBeLessThan(orderId);
  });
});

describe("linked B2B order sync", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rebuilds order lines and total when a draft price and vintage change", async () => {
    const updates: OrderUpdate[] = [];
    const rpcCalls: { fn: string; args: unknown }[] = [];
    let invoiceReads = 0;
    const sb = makeSb({
      invoices: () => {
        invoiceReads += 1;
        return { data: invoiceReads === 1 ? invoiceRow() : updatedInvoice(), error: null };
      },
      order: () => ({ data: staleOrder(), error: null }),
      onOrderUpdate: (update) => updates.push(update),
      onRpc: (fn, args) => rpcCalls.push({ fn, args }),
    });

    await updateInvoiceDraft(sb, {
      invoice_id: INVOICE_ID,
      lines: [{ wine_id: WINE_ID, quantity: 6, unit_price_sek: 121 }],
    });

    expect(rpcCalls.map((call) => call.fn)).toEqual(["replace_invoice_draft_lines"]);
    const rpcArgs = rpcCalls[0]?.args as { p_lines: Array<Record<string, unknown>> };
    expect(rpcArgs.p_lines[0]).toMatchObject({
      wine_id: WINE_ID,
      description: NEW_DESCRIPTION,
      vintage: "2024",
      quantity: 6,
      unit_price_ore: 12100,
      vat_rate: 25,
    });

    expect(updates).toHaveLength(1);
    expect(updates[0]?.id).toBe(ORDER_ROW_ID);
    const payload = updates[0]?.payload ?? {};
    expect(payload).not.toHaveProperty("order_id");
    expect(payload.total_cents).toBe(NEW_TOTALS.total);
    expect(payload.customer_name).toBe(NEW_CUSTOMER);
    expect(payload.customer_email).toBe("bar@example.com");

    const invoiceData = payload.invoice_data as {
      invoiceNumber: string;
      date: string;
      reference: string;
      items: Array<{ description: string; quantity: number; price: number }>;
      amountsOre: { subtotal: number; vat: number; total: number };
      toName: string;
    };
    expect(invoiceData.invoiceNumber).toBe("utkast-aaaaaaaa");
    expect(invoiceData.date).toBe("2026-09-01");
    expect(invoiceData.reference).toBe("PO-1");
    expect(invoiceData.toName).toBe(NEW_CUSTOMER);
    expect(invoiceData.items).toEqual([
      expect.objectContaining({
        description: NEW_DESCRIPTION,
        quantity: 6,
        price: 121,
      }),
    ]);
    expect(invoiceData.amountsOre).toEqual(NEW_TOTALS);
    expect(JSON.stringify(invoiceData.items)).not.toContain("2023");
    expect(payload.total_cents).not.toBe(94500);
  });

  it("rebuilds the draft order before issue_invoice, then refreshes split lines without touching order_id", async () => {
    const updates: OrderUpdate[] = [];
    const steps: string[] = [];
    let invoiceReads = 0;
    const issuedDescription = formatB2bLineDescription("Gemme", "2022", "Peira Levada");
    const sb = makeSb({
      invoices: () => {
        invoiceReads += 1;
        if (invoiceReads === 1) return { data: invoiceRow(), error: null };
        return {
          data: invoiceRow({
            status: "issued",
            invoice_number: "2026-042",
            invoice_date: "2026-12-14",
            due_date: "2027-01-13",
            subtotal_ore: NEW_TOTALS.subtotal,
            vat_ore: NEW_TOTALS.vat,
            total_ore: NEW_TOTALS.total,
            recipient_snapshot: {
              company_name: "Bar Nacka",
              email: "bar@example.com",
              address: "Kajen 1",
              postal_code: "11122",
              city: "Stockholm",
              primary_contact: { name: "Kim", email: "kim@example.com" },
            },
            invoice_lines: [
              {
                id: LINE_ID,
                invoice_id: INVOICE_ID,
                position: 1,
                wine_id: WINE_ID,
                description: issuedDescription,
                vintage: "2022",
                quantity: 6,
                unit_price_ore: 12100,
                vat_rate: 25,
                line_total_ore: NEW_TOTALS.subtotal,
              },
            ],
          }),
          error: null,
        };
      },
      order: () => ({ data: staleOrder(), error: null }),
      onOrderUpdate: (update) => {
        steps.push("order");
        updates.push(update);
      },
      onRpc: (fn) => {
        if (fn === "issue_invoice") steps.push("issue_invoice");
      },
    });

    await issueInvoice(sb, INVOICE_ID);

    expect(steps).toEqual(["order", "issue_invoice", "order"]);
    expect(updates).toHaveLength(2);
    expect(updates[0]?.payload).not.toHaveProperty("order_id");
    expect(updates[0]?.payload).not.toHaveProperty("status");
    expect(updates[0]?.payload.total_cents).toBe(94500);
    const draftData = updates[0]?.payload.invoice_data as {
      items: Array<{ description: string; price: number }>;
    };
    expect(draftData.items[0]?.description).toBe("Gemme 2023 – Peira Levada");
    expect(draftData.items[0]?.price).toBe(126);

    expect(updates[1]?.payload).not.toHaveProperty("order_id");
    expect(updates[1]?.payload).not.toHaveProperty("status");
    expect(updates[1]?.payload.total_cents).toBe(NEW_TOTALS.total);
    const issuedData = updates[1]?.payload.invoice_data as {
      invoiceNumber: string;
      date: string;
      items: Array<{ description: string; price: number }>;
      amountsOre: { total: number };
    };
    expect(issuedData.invoiceNumber).toBe("2026-042");
    expect(issuedData.date).toBe("2026-12-14");
    expect(issuedData.items[0]?.description).toBe(issuedDescription);
    expect(issuedData.items[0]?.price).toBe(121);
    expect(issuedData.amountsOre.total).toBe(NEW_TOTALS.total);
  });

  it("does not change the order once the invoice is issued", async () => {
    const updates: OrderUpdate[] = [];
    const sb = makeSb({
      invoices: () => ({
        data: invoiceRow({ status: "issued", invoice_number: "2026-042" }),
        error: null,
      }),
      onOrderUpdate: (update) => updates.push(update),
    });

    await expect(
      updateInvoiceDraft(sb, {
        invoice_id: INVOICE_ID,
        lines: [{ wine_id: WINE_ID, quantity: 6, unit_price_sek: 100 }],
      }),
    ).rejects.toThrow(/utfärdad/);
    expect(updates).toEqual([]);
  });

  it("keeps order lines through draft, issue, sent, paid and undo paid", async () => {
    let invoice = invoiceRow();
    let order: Record<string, unknown> = {
      ...staleOrder(),
      status: "Utkast",
      total_cents: 94500,
      customer_name: "Gammal Kund AB – Gammal",
      customer_email: "old@example.com",
    };
    const sends: unknown[] = [];
    let contentWrites = 0;

    const sb = {
      from(table: string) {
        let op: "select" | "update" | "insert" = "select";
        let payload: unknown;
        const query: Record<string, unknown> = {};
        const chain = () => query;
        const resolve = () => {
          if (table === "invoices") {
            return { data: invoice, error: null };
          }
          if (table === "wines") {
            return {
              data: [
                {
                  id: WINE_ID,
                  wine_name: "Gemme",
                  vintage: "2024",
                  producer_id: PRODUCER_ID,
                },
              ],
              error: null,
            };
          }
          if (table === "producers") {
            return { data: [{ id: PRODUCER_ID, name: "Peira Levada" }], error: null };
          }
          if (table === "b2b_pallet_shipment_items") {
            return { data: [], error: null };
          }
          if (table === "dirty_wine_orders") {
            if (op === "update") {
              const update = payload as Record<string, unknown>;
              expect(update).not.toHaveProperty("order_id");
              expect(update).not.toHaveProperty("status");
              order = { ...order, ...update };
              contentWrites += 1;
            }
            return { data: order, error: null };
          }
          if (table === "invoice_sends") {
            if (op === "insert") sends.push(payload);
            return { data: null, error: null };
          }
          throw new Error(`unexpected ${op} ${table}`);
        };
        Object.assign(query, {
          select: chain,
          insert: (value: unknown) => {
            op = "insert";
            payload = value;
            return query;
          },
          update: (value: unknown) => {
            op = "update";
            payload = value;
            return query;
          },
          eq: chain,
          in: chain,
          order: chain,
          limit: chain,
          maybeSingle: async () => resolve(),
          single: async () => resolve(),
          then: (
            onFulfilled: (value: { data: unknown; error: null }) => unknown,
            onRejected?: (reason: unknown) => unknown,
          ) => Promise.resolve(resolve()).then(onFulfilled, onRejected),
        });
        return query;
      },
      rpc: async (fn: string, args: unknown) => {
        const params = (args ?? {}) as Record<string, unknown>;
        if (fn === "replace_invoice_draft_lines") {
          invoice = updatedInvoice();
        }
        if (fn === "issue_invoice") {
          const serial = `${stockholmToday().slice(0, 4)}-001`;
          invoice = {
            ...invoice,
            status: "issued",
            invoice_number: serial,
            invoice_date: stockholmToday(),
            due_date: "2099-01-01",
          };
          order = {
            ...order,
            order_id: serial,
            status: invoiceOrderStatusLabel("issued", "2099-01-01", stockholmToday()),
          };
        }
        if (fn === "mark_invoice_paid") {
          const amount = Number(params.p_amount_ore);
          invoice = {
            ...invoice,
            status: amount >= Number(invoice.total_ore) ? "paid" : "issued",
            paid_at: params.p_paid_at,
            paid_amount_ore: amount,
          };
          order = {
            ...order,
            status: invoiceOrderStatusLabel(
              invoice.status as "paid" | "issued",
              String(invoice.due_date),
              stockholmToday(),
            ),
          };
        }
        if (fn === "unmark_invoice_paid") {
          invoice = {
            ...invoice,
            status: "issued",
            paid_at: null,
            paid_amount_ore: null,
          };
          order = {
            ...order,
            status: invoiceOrderStatusLabel("issued", String(invoice.due_date), stockholmToday()),
          };
        }
        return { data: null, error: null };
      },
    } as unknown as SupabaseClient;

    function snapshot() {
      const data = order.invoice_data as {
        invoiceNumber: string;
        items: Array<{ description: string; quantity: number; price: number }>;
        amountsOre: { subtotal: number; vat: number; total: number };
      };
      return {
        order_id: order.order_id,
        status: order.status,
        total_cents: order.total_cents,
        invoiceNumber: data.invoiceNumber,
        items: data.items.map((item) => ({
          description: item.description,
          quantity: item.quantity,
          price: item.price,
        })),
        amountsOre: data.amountsOre,
      };
    }

    const lines = {
      items: [
        {
          description: NEW_DESCRIPTION,
          quantity: 6,
          price: 121,
        },
      ],
      amountsOre: NEW_TOTALS,
      total_cents: NEW_TOTALS.total,
    };

    await updateInvoiceDraft(sb, {
      invoice_id: INVOICE_ID,
      lines: [{ wine_id: WINE_ID, quantity: 6, unit_price_sek: 121 }],
    });
    expect(snapshot()).toMatchObject({
      order_id: "utkast-aaaaaaaa",
      status: "Utkast",
      ...lines,
      invoiceNumber: "utkast-aaaaaaaa",
    });

    await issueInvoice(sb, INVOICE_ID);
    const serial = `${stockholmToday().slice(0, 4)}-001`;
    expect(snapshot()).toMatchObject({
      order_id: serial,
      status: "Utfärdad",
      ...lines,
      invoiceNumber: serial,
    });
    const issued = snapshot();
    const writesAfterIssue = contentWrites;

    await markInvoiceSent(sb, {
      invoiceId: INVOICE_ID,
      sentAt: stockholmToday(),
      sentTo: "bar@example.com",
    });
    expect(sends).toHaveLength(1);
    expect(snapshot()).toEqual(issued);
    expect(contentWrites).toBe(writesAfterIssue);

    await markInvoicePaid(sb, {
      invoiceId: INVOICE_ID,
      paidAt: stockholmToday(),
      amountOre: NEW_TOTALS.total,
    });
    expect(snapshot()).toEqual({ ...issued, status: "Betald" });
    expect(contentWrites).toBe(writesAfterIssue);

    await unmarkInvoicePaid(sb, INVOICE_ID);
    expect(snapshot()).toEqual(issued);
    expect(contentWrites).toBe(writesAfterIssue);
  });
});
