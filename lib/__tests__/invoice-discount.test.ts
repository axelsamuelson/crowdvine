import { describe, expect, it } from "vitest";
import { invoiceDiscountOre } from "@/lib/invoices/money";
import { summarizeInvoice } from "@/lib/invoice-total";
import { savedInvoiceToInvoiceData } from "@/lib/invoices/present";
import type { SavedInvoice } from "@/lib/invoices/drafts";
import type { InvoiceData } from "@/types/invoice";

describe("invoiceDiscountOre", () => {
  it("applies percentage before VAT rounding", () => {
    expect(invoiceDiscountOre(1_506_600, "percentage", 5)).toBe(75_330);
    expect(invoiceDiscountOre(100_000, "amount", 250)).toBe(25_000);
    expect(invoiceDiscountOre(10_000, "amount", 500)).toBe(10_000);
    expect(invoiceDiscountOre(0, "percentage", 5)).toBe(0);
  });
});

describe("invoice preview discount presentation", () => {
  it("maps stored 5% discount into InvoiceData and summary", () => {
    const invoice: SavedInvoice = {
      id: "24b85bbe-7e33-4c7c-95f9-abb32e4c3b1d",
      invoice_number: "2026-004",
      status: "issued",
      recipient_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      recipient_snapshot: { company_name: "MILLE LABS AB", email: "a@b.se" },
      sender_snapshot: { company_name: "EURPACT OÜ" },
      ship_to: null,
      invoice_date: "2026-12-14",
      delivery_date: null,
      payment_terms_days: 30,
      due_date: "2027-01-13",
      currency: "SEK",
      subtotal_ore: 1_431_270,
      vat_ore: 357_824,
      total_ore: 1_789_094,
      discount_type: "percentage",
      discount_value: 5,
      language: "sv",
      notes: "Priserna inkluderar 5 % rabatt.",
      created_via: "admin",
      created_at: "2026-12-01T10:00:00.000Z",
      updated_at: "2026-12-01T10:00:00.000Z",
      issued_at: "2026-12-14T10:00:00.000Z",
      paid_at: null,
      paid_amount_ore: null,
      payment_reference: null,
      payment_note: null,
      sends: [],
      lines: [
        {
          id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
          invoice_id: "24b85bbe-7e33-4c7c-95f9-abb32e4c3b1d",
          position: 1,
          wine_id: null,
          description: "Testvin",
          vintage: "2024",
          quantity: 10,
          unit_price_ore: 150_660,
          vat_rate: 25,
          line_total_ore: 1_506_600,
        },
      ],
      recipient: null,
    };

    const data = savedInvoiceToInvoiceData(invoice, null);
    expect(data.discountType).toBe("percentage");
    expect(data.discountValue).toBe(5);
    expect(data.amountsOre).toEqual({
      subtotal: 1_431_270,
      vat: 357_824,
      total: 1_789_094,
    });

    const summary = summarizeInvoice(data);
    expect(Math.round(summary.invoiceDiscount * 100)).toBe(75_330);
    expect(data.items[0]?.price).toBe(1506.6);
  });

  it("keeps create-flow InvoiceData discount in summarizeInvoice", () => {
    const data = {
      discountType: "percentage",
      discountValue: 5,
      applyInvoiceDiscountToDiscountedItems: true,
      currency: "SEK",
      taxRate: 25,
      shippingHandlingAmount: 0,
      items: [
        {
          id: "1",
          description: "Vin",
          quantity: 10,
          price: 100,
          currency: "SEK",
          exchangeRate: 1,
          discountType: "percentage",
          discountValue: 0,
        },
      ],
    } as InvoiceData;

    const summary = summarizeInvoice(data);
    expect(summary.invoiceDiscount).toBe(50);
    expect(summary.exVat).toBe(950);
  });
});
