"use client";

import { useEffect, useMemo, useState } from "react";
import { InvoicePreview } from "@/components/admin/invoice-preview";
import type { InvoiceSenderDefaults } from "@/app/api/admin/invoice-sender-defaults/route";
import { summarizeInvoice } from "@/lib/invoice-total";
import { savedInvoiceToInvoiceData } from "@/lib/invoices/present";
import type { SavedInvoice } from "@/lib/invoices/drafts";
import type { InvoiceData } from "@/types/invoice";

function calculateItemDiscount(item: InvoiceData["items"][0]): number {
  const itemSubtotal = item.quantity * item.price;
  if (item.discountValue <= 0) return 0;
  if (item.discountType === "percentage") {
    return itemSubtotal * (item.discountValue / 100);
  }
  return Math.min(item.discountValue, itemSubtotal);
}

function calculateItemTotal(item: InvoiceData["items"][0], currency: string): number {
  const itemSubtotal = item.quantity * item.price;
  const itemDiscount = calculateItemDiscount(item);
  const itemNetTotal = itemSubtotal - itemDiscount;
  return item.currency === currency ? itemNetTotal : itemNetTotal * item.exchangeRate;
}

export function InvoiceDocumentPreview({
  invoice,
  invoiceRef,
}: {
  invoice: SavedInvoice;
  invoiceRef?: React.RefObject<HTMLDivElement | null>;
}) {
  const [dirtyWineLogoUrl, setDirtyWineLogoUrl] = useState<string | null>(null);
  const [sender, setSender] = useState<InvoiceSenderDefaults | null>(null);

  useEffect(() => {
    fetch("/api/admin/invoice-sender-defaults")
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => setSender(data))
      .catch(() => setSender(null));
  }, []);

  useEffect(() => {
    fetch("/api/site-content/header_logo_dirtywine", { cache: "no-store" })
      .then((response) => response.json())
      .then((data) => {
        const url = typeof data?.value === "string" ? data.value.trim() : "";
        if (url && url !== "null") setDirtyWineLogoUrl(url);
      })
      .catch(() => {});
  }, []);

  const invoiceData = useMemo(
    () => savedInvoiceToInvoiceData(invoice, sender),
    [invoice, sender],
  );
  const summary = useMemo(() => summarizeInvoice(invoiceData), [invoiceData]);
  const linesSubtotal = summary.lines.reduce((sum, line) => sum + line.lineTotal, 0);

  return (
    <div ref={invoiceRef} className="overflow-x-auto rounded-xl border border-border bg-white">
      <InvoicePreview
        invoiceData={invoiceData}
        dirtyWineLogoUrl={dirtyWineLogoUrl}
        calculateItemDiscount={calculateItemDiscount}
        calculateItemTotal={(item) => calculateItemTotal(item, invoiceData.currency)}
        calculateTotalItemDiscounts={() => summary.lineDiscount}
        calculateSubtotal={() => linesSubtotal}
        calculateDiscount={() => summary.invoiceDiscount}
        calculateTaxableAmount={() => linesSubtotal - summary.invoiceDiscount}
        calculateShipping={() => Number(invoiceData.shippingHandlingAmount) || 0}
        calculateTotalExclVAT={() => summary.exVat}
        calculateTax={() =>
          invoiceData.amountsOre ? invoiceData.amountsOre.vat / 100 : summary.vat
        }
        calculateTotal={() =>
          invoiceData.amountsOre ? invoiceData.amountsOre.total / 100 : summary.total
        }
      />
    </div>
  );
}
