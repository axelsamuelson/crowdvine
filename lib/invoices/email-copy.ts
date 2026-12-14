import { escapeHtmlBasic } from "@/lib/email/escape-html";
import {
  formatInvoiceCurrency,
  invoiceDocumentCopy,
  parseInvoiceLanguage,
} from "@/lib/invoices/document-copy";
import type { SavedInvoice } from "@/lib/invoices/drafts";
import { formatStockholmDate, invoicePaymentReferenceLine } from "@/lib/invoices/status";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmailList(value: string | string[] | null | undefined): string[] {
  const raw = Array.isArray(value) ? value : value ? [value] : [];
  const seen = new Set<string>();
  const emails: string[] = [];
  for (const item of raw) {
    for (const part of item.split(/[,;\s]+/)) {
      const email = part.trim().toLowerCase();
      if (!email || seen.has(email)) continue;
      if (!EMAIL_RE.test(email)) {
        throw new Error(`Ogiltig e-post: ${part.trim()}`);
      }
      seen.add(email);
      emails.push(email);
    }
  }
  return emails;
}

/** Primary contact first, then the recipient's invoice address. */
export function defaultInvoiceRecipientEmails(invoice: SavedInvoice): string[] {
  const snapshot = invoice.recipient_snapshot;
  const snapshotContact = snapshot?.primary_contact;
  const snapshotContactEmail =
    snapshotContact &&
    typeof snapshotContact === "object" &&
    !Array.isArray(snapshotContact) &&
    typeof (snapshotContact as { email?: unknown }).email === "string"
      ? (snapshotContact as { email: string }).email
      : null;
  const snapshotEmail = typeof snapshot?.email === "string" ? snapshot.email : null;
  const candidates = [
    snapshotContactEmail,
    invoice.recipient?.primary_contact?.email ?? null,
    snapshotEmail,
    invoice.recipient?.email ?? null,
  ];
  for (const candidate of candidates) {
    if (!candidate?.trim()) continue;
    try {
      const emails = normalizeEmailList(candidate);
      if (emails.length > 0) return emails;
    } catch {
      continue;
    }
  }
  return [];
}

export function defaultInvoiceEmailText(invoice: SavedInvoice): string {
  const number = invoice.invoice_number?.trim();
  if (!number) {
    throw new Error("Fakturan saknar fakturanummer");
  }
  const language = parseInvoiceLanguage(invoice.language);
  const t = invoiceDocumentCopy(language);
  const amount = formatInvoiceCurrency(
    invoice.total_ore / 100,
    invoice.currency || "SEK",
    language,
  );
  const reference = invoicePaymentReferenceLine(number, language) ?? "";
  const due = invoice.due_date
    ? t.emailDue(formatStockholmDate(invoice.due_date))
    : null;
  return [
    t.emailGreeting,
    "",
    t.emailBody(number, amount),
    ...(due ? [due] : []),
    "",
    reference,
    "",
    t.emailSignOff,
    "Dirty Wine",
  ].join("\n");
}

export function invoiceEmailHtml(text: string): string {
  return `<div style="font-family:sans-serif;font-size:14px;line-height:1.5;color:#111">${escapeHtmlBasic(text).replace(/\n/g, "<br>")}</div>`;
}

export function invoiceEmailSubject(
  invoiceNumber: string,
  language: "sv" | "en" = "sv",
): string {
  return invoiceDocumentCopy(language).emailSubject(invoiceNumber.trim());
}
