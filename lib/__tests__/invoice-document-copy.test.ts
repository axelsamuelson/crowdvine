import { describe, expect, it } from "vitest";
import {
  formatInvoiceCurrency,
  invoiceDocumentCopy,
  parseInvoiceLanguage,
} from "@/lib/invoices/document-copy";
import { invoicePaymentReferenceLine } from "@/lib/invoices/status";
import { defaultInvoiceEmailText, invoiceEmailSubject } from "@/lib/invoices/email-copy";
import type { SavedInvoice } from "@/lib/invoices/drafts";

describe("invoice document language", () => {
  it("parses language and keeps labels monolingual", () => {
    expect(parseInvoiceLanguage("en")).toBe("en");
    expect(parseInvoiceLanguage("sv")).toBe("sv");
    expect(parseInvoiceLanguage(null)).toBe("sv");

    const sv = invoiceDocumentCopy("sv");
    const en = invoiceDocumentCopy("en");
    expect(sv.billTo).toBe("Fakturera till");
    expect(en.billTo).toBe("Bill to");
    expect(sv.shipTo).not.toContain("Ship");
    expect(en.title).toBe("Invoice");
    expect(sv.paymentReference("2026-004")).toContain("fakturanummer");
    expect(en.paymentReference("2026-004")).toContain("invoice number");
  });

  it("formats money and payment reference by language", () => {
    expect(formatInvoiceCurrency(100, "SEK", "sv")).toMatch(/100/);
    expect(invoicePaymentReferenceLine("2026-004", "en")).toMatch(/payment reference/);
    expect(invoiceEmailSubject("2026-004", "en")).toBe("Invoice 2026-004");
    expect(invoiceEmailSubject("2026-004", "sv")).toBe("Faktura 2026-004");
  });

  it("builds English email body from invoice language", () => {
    const invoice = {
      invoice_number: "2026-004",
      currency: "SEK",
      total_ore: 125000,
      due_date: "2026-12-20",
      language: "en",
    } as SavedInvoice;
    const text = defaultInvoiceEmailText(invoice);
    expect(text).toContain("Hello,");
    expect(text).toContain("Please find invoice 2026-004");
    expect(text).toContain("Kind regards");
    expect(text).not.toContain("Hej");
  });
});
