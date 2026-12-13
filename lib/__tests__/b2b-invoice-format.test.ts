import { describe, expect, it } from "vitest";
import {
  draftB2bOrderId,
  formatB2bBillToName,
  formatB2bLineDescription,
  INVOICE_FOOTER_FALLBACK,
} from "@/lib/invoices/b2b-format";
import {
  marginForB2bTargetPrice,
  resolveB2bPriceExclVatSek,
} from "@/lib/b2b/wine-price";

describe("B2B invoice format", () => {
  it("names the customer company and contact the way admin does", () => {
    expect(formatB2bBillToName("MILLE LABS AB", "Lars-Erik Nystedt")).toBe(
      "MILLE LABS AB – Lars-Erik Nystedt",
    );
    expect(formatB2bBillToName("MILLE LABS AB", "")).toBe("MILLE LABS AB");
  });

  it("describes a line as wine, vintage and producer", () => {
    expect(formatB2bLineDescription("Otium", "2023", "Peira Levada")).toBe(
      "Otium 2023 – Peira Levada",
    );
  });

  it("uses a draft id that is not an invoice number", () => {
    const id = draftB2bOrderId("24b85bbe-7e33-4c7c-95f9-abb32e4c3b1d");
    expect(id).toBe("utkast-24b85bbe");
    expect(id).not.toMatch(/^\d{4}-\d{3}$/);
    expect(id).not.toMatch(/^INV-\d+$/);
  });

  it("keeps the admin footer fallback in one place", () => {
    expect(INVOICE_FOOTER_FALLBACK).toBe("Thank you for your business!");
  });
});

describe("B2B shop price", () => {
  it("prices Otium at 126 kr exkl. moms from cost, tax, freight and 20% margin", () => {
    const shipping = 8370 / 702;
    const price = resolveB2bPriceExclVatSek(6, 11.13, 2219, 20, shipping);
    expect(price).toBe(126);
  });

  it("solves the margin so the shared formula lands on a target price", () => {
    const shipping = 8370 / 702;
    const margin = marginForB2bTargetPrice(6, 11.13, 2219, shipping, 130);
    expect(margin).not.toBeNull();
    expect(
      resolveB2bPriceExclVatSek(6, 11.13, 2219, margin ?? 0, shipping),
    ).toBe(130);
  });
});
