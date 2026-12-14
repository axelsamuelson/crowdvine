import { describe, expect, it } from "vitest";
import { summarizeInvoice } from "@/lib/invoice-total";
import type { InvoiceData, LineItem } from "@/types/invoice";

function line(partial: Pick<LineItem, "description" | "quantity" | "price" | "discountType" | "discountValue">): LineItem {
  return {
    id: partial.description,
    currency: "SEK",
    exchangeRate: 1,
    ...partial,
  };
}

function invoice(partial: Pick<InvoiceData, "items" | "discountType" | "discountValue">): InvoiceData {
  return {
    invoiceNumber: "INV-TEST",
    date: "2026-05-25",
    dueDate: "2026-06-24",
    companyName: "",
    companyLogo: "",
    companyDetails: "",
    fromName: "",
    fromEmail: "",
    fromAddress: "",
    toName: "",
    toEmail: "",
    toAddress: "",
    items: partial.items,
    notes: "",
    taxRate: 25,
    currency: "SEK",
    footer: "",
    discountType: partial.discountType,
    discountValue: partial.discountValue,
    applyInvoiceDiscountToDiscountedItems: false,
    shippingHandlingAmount: 0,
  };
}

function cents(amount: number): number {
  return Math.round(amount * 100);
}

describe("summarizeInvoice", () => {
  it("matches INV-6213 after line discounts", () => {
    const summary = summarizeInvoice(
      invoice({
        discountType: "percentage",
        discountValue: 0,
        items: [
          line({ description: "Extralucide", quantity: 24, price: 139.14, discountType: "amount", discountValue: 99.36 }),
          line({ description: "Maelström", quantity: 24, price: 145.68, discountType: "amount", discountValue: 256.32 }),
        ],
      }),
    );
    expect(summary.lines).toHaveLength(2);
    expect(cents(summary.exVat)).toBe(648000);
    expect(cents(summary.vat)).toBe(162000);
    expect(cents(summary.total)).toBe(810000);
  });

  it("matches INV-5488 after the 5 percent invoice discount", () => {
    const summary = summarizeInvoice(
      invoice({
        discountType: "percentage",
        discountValue: 5,
        items: [
          line({ description: "Carignan Radical", quantity: 6, price: 196.96, discountType: "percentage", discountValue: 0 }),
          line({ description: "Extralucide", quantity: 6, price: 138.51, discountType: "percentage", discountValue: 0 }),
          line({ description: "Flore Et Sens", quantity: 6, price: 138.51, discountType: "percentage", discountValue: 0 }),
          line({ description: "Leno Dolce Sole", quantity: 6, price: 248.91, discountType: "percentage", discountValue: 0 }),
          line({ description: "Les Tremieres", quantity: 6, price: 157.99, discountType: "percentage", discountValue: 0 }),
          line({ description: "Maelström", quantity: 6, price: 145, discountType: "percentage", discountValue: 0 }),
          line({ description: "Mangourass", quantity: 6, price: 151.5, discountType: "percentage", discountValue: 0 }),
          line({ description: "Matiere Noire", quantity: 6, price: 157.99, discountType: "percentage", discountValue: 0 }),
          line({ description: "Miss Piggy Blues", quantity: 8, price: 125.52, discountType: "percentage", discountValue: 0 }),
          line({ description: "Otium", quantity: 6, price: 119.03, discountType: "percentage", discountValue: 0 }),
          line({ description: "Perdu dans les Dunes", quantity: 6, price: 138.51, discountType: "percentage", discountValue: 0 }),
          line({ description: "Ultravision", quantity: 6, price: 132.02, discountType: "percentage", discountValue: 0 }),
          line({ description: "Vermentino", quantity: 6, price: 222.93, discountType: "percentage", discountValue: 0 }),
          line({ description: "Zeph", quantity: 4, price: 132.02, discountType: "percentage", discountValue: 0 }),
        ],
      }),
    );
    expect(summary.lines).toHaveLength(14);
    expect(summary.lines.reduce((sum, row) => sum + row.quantity, 0)).toBe(84);
    expect(cents(summary.total)).toBe(1569804);
  });
});
