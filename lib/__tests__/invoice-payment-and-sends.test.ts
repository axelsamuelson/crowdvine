import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { renderInvoicePdf } from "@/lib/invoices/pdf";
import type { SavedInvoice } from "@/lib/invoices/drafts";
import { defaultInvoiceEmailText, defaultInvoiceRecipientEmails } from "@/lib/invoices/email-copy";
import {
  invoiceSendStatusFromResendEvent,
  verifyResendWebhook,
} from "@/lib/email/resend-webhook";
import {
  dueDateDistanceLabel,
  invoiceBadgeLabel,
  invoiceDisplayStatus,
  invoiceMatchesAdminFilter,
  invoiceOrderStatusLabel,
  invoicePaymentReferenceLine,
  invoiceSendIsLate,
  isPartialPayment,
  statusAfterPayment,
  type InvoiceStatusFields,
} from "@/lib/invoices/status";

const TODAY = "2026-12-14";

function invoice(overrides: Partial<InvoiceStatusFields> = {}): InvoiceStatusFields {
  return {
    status: "issued",
    due_date: "2026-12-20",
    total_ore: 125000,
    paid_amount_ore: null,
    issued_at: "2026-12-14T10:00:00.000Z",
    invoice_date: "2026-12-14",
    ...overrides,
  };
}

function saved(overrides: Partial<SavedInvoice> = {}): SavedInvoice {
  const id = "11111111-1111-4111-8111-111111111111";
  return {
    id,
    invoice_number: "2026-014",
    status: "issued",
    recipient_id: "22222222-2222-4222-8222-222222222222",
    recipient_snapshot: {
      company_name: "Test AB",
      email: "faktura@test.se",
      primary_contact: { name: "Ada", email: "ada@test.se" },
    },
    sender_snapshot: {
      company_name: "EURPACT OÜ",
      clearing_number: "8105-9",
      account_number: "1234567",
    },
    ship_to: null,
    invoice_date: "2026-12-01",
    delivery_date: null,
    payment_terms_days: 30,
    due_date: "2026-12-10",
    currency: "SEK",
    subtotal_ore: 100000,
    vat_ore: 25000,
    total_ore: 125000,
    discount_type: "percentage",
    discount_value: 0,
    language: "sv",
    notes: null,
    created_via: "admin",
    created_at: "2026-12-01T10:00:00.000Z",
    updated_at: "2026-12-01T10:00:00.000Z",
    issued_at: "2026-12-01T10:00:00.000Z",
    paid_at: null,
    paid_amount_ore: null,
    payment_reference: null,
    payment_note: null,
    sends: [],
    lines: [
      {
        id: "33333333-3333-4333-8333-333333333333",
        invoice_id: id,
        position: 1,
        wine_id: null,
        description: "Vin",
        vintage: "2024",
        quantity: 6,
        unit_price_ore: 10000,
        vat_rate: 25,
        line_total_ore: 60000,
      },
    ],
    recipient: {
      company_name: "Test AB",
      org_number: "556677-8899",
      email: "faktura@test.se",
      address: "Gatan 1",
      postal_code: "11122",
      city: "Stockholm",
      primary_contact: {
        name: "Ada",
        email: "ada@test.se",
        phone: null,
        title: null,
      },
    },
    ...overrides,
  };
}

describe("invoice payment status", () => {
  it("keeps a partial amount issued and labels it Delvis betald", () => {
    expect(statusAfterPayment(50000, 125000)).toBe("issued");
    const row = invoice({ paid_amount_ore: 50000 });
    expect(isPartialPayment(row)).toBe(true);
    expect(invoiceDisplayStatus(row, TODAY)).toBe("Delvis betald");
    expect(invoiceMatchesAdminFilter(row, "unpaid", TODAY)).toBe(true);
    expect(invoiceMatchesAdminFilter(row, "paid", TODAY)).toBe(false);
    expect(invoiceOrderStatusLabel("issued", row.due_date, TODAY)).toBe("Utfärdad");
  });

  it("marks a full amount paid", () => {
    expect(statusAfterPayment(125000, 125000)).toBe("paid");
    const row = invoice({ status: "paid", paid_amount_ore: 125000, paid_at: TODAY } as InvoiceStatusFields);
    expect(invoiceDisplayStatus(row, TODAY)).toBe("Betald");
    expect(invoiceOrderStatusLabel("paid", row.due_date, TODAY)).toBe("Betald");
  });

  it("treats an issued invoice past due as overdue, including a partial payment", () => {
    const overdue = invoice({ due_date: "2026-12-01" });
    expect(invoiceMatchesAdminFilter(overdue, "overdue", TODAY)).toBe(true);
    expect(invoiceMatchesAdminFilter(overdue, "unpaid", TODAY)).toBe(false);
    expect(invoiceDisplayStatus(overdue, TODAY)).toBe("Förfallen");
    expect(invoiceOrderStatusLabel("issued", "2026-12-01", TODAY)).toBe("Förfallen");

    const partialOverdue = invoice({ due_date: "2026-12-01", paid_amount_ore: 1000 });
    expect(invoiceMatchesAdminFilter(partialOverdue, "overdue", TODAY)).toBe(true);
    expect(invoiceDisplayStatus(partialOverdue, TODAY)).toBe("Förfallen · Delvis betald");
    expect(invoiceMatchesAdminFilter({ ...partialOverdue, status: "paid" }, "overdue", TODAY)).toBe(false);
  });

  it("labels a sent issued invoice as Skickad and counts days until due", () => {
    const row = invoice();
    const sent = [{ sent_at: "2026-12-14T12:00:00.000Z", sent_to: ["a@b.se"], status: "sent" as const }];
    expect(invoiceBadgeLabel(row, [], TODAY)).toBe("Utfärdad");
    expect(invoiceBadgeLabel(row, sent, TODAY)).toBe("Skickad");
    expect(invoiceBadgeLabel(invoice({ status: "paid" }), sent, TODAY)).toBe("Betald");
    expect(dueDateDistanceLabel("2026-12-20", TODAY)).toBe("6 dagar till förfallodatum");
    expect(dueDateDistanceLabel("2026-12-15", TODAY)).toBe("1 dag till förfallodatum");
    expect(dueDateDistanceLabel(TODAY, TODAY)).toBe("Förfaller i dag");
    expect(dueDateDistanceLabel("2026-12-13", TODAY)).toBe("1 dag sedan förfallodatum");
    expect(dueDateDistanceLabel("2026-12-01", TODAY)).toBe("13 dagar sedan förfallodatum");
  });

  it("rejects a zero payment when the invoice has a total", () => {
    expect(() => statusAfterPayment(0, 125000)).toThrow(/större än 0/);
  });
});

describe("invoice sends", () => {
  it("flags an issued invoice that was not sent within 2 days", () => {
    const late = invoice({ issued_at: "2026-12-10T08:00:00.000Z", invoice_date: "2026-12-10" });
    expect(invoiceSendIsLate(late, [], TODAY)).toBe(true);
    expect(invoiceSendIsLate(late, [{ sent_at: "2026-12-12T12:00:00.000Z", sent_to: ["a@b.se"], status: "sent" }], TODAY)).toBe(false);
    expect(invoiceSendIsLate(invoice({ issued_at: "2026-12-13T08:00:00.000Z" }), [], TODAY)).toBe(false);
    expect(invoiceSendIsLate({ ...late, status: "paid" }, [], TODAY)).toBe(false);
  });

  it("prefers the primary contact and includes the payment sentence", () => {
    const row = saved();
    expect(defaultInvoiceRecipientEmails(row)).toEqual(["ada@test.se"]);
    expect(defaultInvoiceEmailText(row)).toContain(
      "Ange fakturanummer 2026-014 som meddelande vid betalning.",
    );
  });

  it("falls back to the invoice email when the contact has none", () => {
    const row = saved({
      recipient_snapshot: { company_name: "Test AB", email: "faktura@test.se", primary_contact: { name: "Ada", email: "" } },
      recipient: {
        company_name: "Test AB",
        org_number: "",
        email: "faktura@test.se",
        address: "",
        postal_code: "",
        city: "",
        primary_contact: { name: "Ada", email: null, phone: null, title: null },
      },
    });
    expect(defaultInvoiceRecipientEmails(row)).toEqual(["faktura@test.se"]);
  });

  it("maps Resend bounce and failure, and verifies the Svix signature", () => {
    expect(invoiceSendStatusFromResendEvent("email.bounced")).toBe("bounced");
    expect(invoiceSendStatusFromResendEvent("email.failed")).toBe("failed");
    expect(invoiceSendStatusFromResendEvent("email.delivered")).toBeNull();

    const secretBytes = Buffer.from("invoice-webhook-secret");
    const secret = `whsec_${secretBytes.toString("base64")}`;
    const payload = JSON.stringify({ type: "email.bounced", data: { email_id: "em_1" } });
    const id = "msg_1";
    const timestamp = "1700000000";
    const signature = createHmac("sha256", secretBytes)
      .update(`${id}.${timestamp}.${payload}`)
      .digest("base64");
    expect(
      verifyResendWebhook({
        payload,
        secret,
        nowMs: 1700000000 * 1000,
        headers: { id, timestamp, signature: `v1,${signature}` },
      }),
    ).toBe(true);
    expect(
      verifyResendWebhook({
        payload,
        secret,
        nowMs: 1700000000 * 1000,
        headers: { id, timestamp, signature: "v1,not-the-signature" },
      }),
    ).toBe(false);
  });
});

describe("invoice pdf payment reference", () => {
  it("prints the invoice number as the payment message", () => {
    expect(invoicePaymentReferenceLine("2026-014")).toBe(
      "Ange fakturanummer 2026-014 som meddelande vid betalning.",
    );
    expect(invoicePaymentReferenceLine("  ")).toBeNull();
    const pdf = Buffer.from(renderInvoicePdf(saved(), null)).toString("latin1");
    expect(pdf).toContain("Ange fakturanummer 2026-014 som meddelande vid betalning.");
  });
});

describe("migration 329 invoice payment and sends", () => {
  const sql = readFileSync(
    resolve(process.cwd(), "migrations/329_invoice_payment_and_sends.sql"),
    "utf8",
  );

  it("adds payment columns, invoice_sends, and the paid/unmark functions", () => {
    expect(sql).toMatch(/ADD COLUMN IF NOT EXISTS paid_at date/);
    expect(sql).toMatch(/ADD COLUMN IF NOT EXISTS paid_amount_ore bigint/);
    expect(sql).toMatch(/ADD COLUMN IF NOT EXISTS payment_reference text/);
    expect(sql).toMatch(/ADD COLUMN IF NOT EXISTS payment_note text/);
    expect(sql).toMatch(/CREATE TABLE IF NOT EXISTS invoice_sends/);
    expect(sql).toMatch(/method IN \('email_pact', 'manual'\)/);
    expect(sql).toMatch(/status IN \('sent', 'failed', 'bounced'\)/);
    expect(sql).toMatch(/FUNCTION mark_invoice_paid/);
    expect(sql).toMatch(/FUNCTION unmark_invoice_paid/);
    expect(sql).toMatch(/Förfallen/);
    expect(sql).toMatch(/GRANT EXECUTE ON FUNCTION mark_invoice_paid/);
    expect(sql).toMatch(/ENABLE ROW LEVEL SECURITY/);
  });
});
