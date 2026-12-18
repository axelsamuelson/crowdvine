/** Display and filter rules for B2B invoice payment and sending. Dates are YYYY-MM-DD. */

export type InvoiceStatus = "draft" | "issued" | "paid" | "void";

export type InvoiceAdminFilter = "draft" | "unpaid" | "overdue" | "paid" | "void";

export type InvoiceSendStatus = "sent" | "failed" | "bounced";

export type InvoiceStatusFields = {
  status: InvoiceStatus;
  due_date: string | null;
  total_ore: number;
  paid_amount_ore: number | null;
  issued_at?: string | null;
  invoice_date?: string | null;
};

export type InvoiceSendFields = {
  sent_at: string;
  sent_to: string[];
  status: InvoiceSendStatus;
  method?: "email_pact" | "manual";
};

export const INVOICE_SEND_DEADLINE_DAYS = 2;

const STOCKHOLM = "Europe/Stockholm";

export function stockholmToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: STOCKHOLM,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** Calendar days from `fromDate` to `toDate`. Positive when `toDate` is later. */
export function calendarDaysBetween(fromDate: string, toDate: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fromDate) || !/^\d{4}-\d{2}-\d{2}$/.test(toDate)) {
    return null;
  }
  const [y1, m1, d1] = fromDate.split("-").map(Number);
  const [y2, m2, d2] = toDate.split("-").map(Number);
  const from = Date.UTC(y1, m1 - 1, d1);
  const to = Date.UTC(y2, m2 - 1, d2);
  return Math.round((to - from) / 86_400_000);
}

export function stockholmDateKey(iso: string): string | null {
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return stockholmToday(date);
}

export function isInvoiceOverdue(invoice: InvoiceStatusFields, today: string): boolean {
  return (
    invoice.status === "issued" &&
    Boolean(invoice.due_date) &&
    (invoice.due_date as string) < today
  );
}

export function isPartialPayment(invoice: InvoiceStatusFields): boolean {
  return (
    invoice.status === "issued" &&
    invoice.paid_amount_ore != null &&
    invoice.paid_amount_ore > 0 &&
    invoice.paid_amount_ore < invoice.total_ore
  );
}

/** Full payment sets paid. Anything recorded below the total stays issued. */
export function statusAfterPayment(amountOre: number, totalOre: number): "paid" | "issued" {
  if (!Number.isSafeInteger(amountOre) || amountOre < 0) {
    throw new Error("Ogiltigt belopp");
  }
  if (amountOre === 0 && totalOre > 0) {
    throw new Error("Beloppet måste vara större än 0");
  }
  return amountOre >= totalOre ? "paid" : "issued";
}

export function invoiceMatchesAdminFilter(
  invoice: InvoiceStatusFields,
  filter: InvoiceAdminFilter,
  today: string,
): boolean {
  switch (filter) {
    case "draft":
      return invoice.status === "draft";
    case "paid":
      return invoice.status === "paid";
    case "void":
      return invoice.status === "void";
    case "overdue":
      return isInvoiceOverdue(invoice, today);
    case "unpaid":
      return invoice.status === "issued" && !isInvoiceOverdue(invoice, today);
    default:
      return false;
  }
}

export function invoiceDisplayStatus(invoice: InvoiceStatusFields, today: string): string {
  if (invoice.status === "draft") return "Utkast";
  if (invoice.status === "void") return "Makulerad";
  if (invoice.status === "paid") return "Betald";
  const partial = isPartialPayment(invoice);
  const overdue = isInvoiceOverdue(invoice, today);
  if (overdue && partial) return "Förfallen · Delvis betald";
  if (partial) return "Delvis betald";
  if (overdue) return "Förfallen";
  return "Utfärdad";
}

/** Overview badge. A sent issued invoice reads Skickad until it is overdue, partial or paid. */
export function invoiceBadgeLabel(
  invoice: InvoiceStatusFields,
  sends: InvoiceSendFields[],
  today: string,
): string {
  const base = invoiceDisplayStatus(invoice, today);
  if (base === "Utfärdad" && invoiceWasSent(sends)) return "Skickad";
  return base;
}

/** Days until the due date, or days since it passed. */
export function dueDateDistanceLabel(dueDate: string | null, today: string): string | null {
  const days = daysSinceDue(dueDate, today);
  if (days == null) return null;
  if (days > 0) {
    return days === 1 ? "1 dag sedan förfallodatum" : `${days} dagar sedan förfallodatum`;
  }
  if (days === 0) return "Förfaller i dag";
  const until = -days;
  return until === 1 ? "1 dag till förfallodatum" : `${until} dagar till förfallodatum`;
}

/** Status stored on dirty_wine_orders for a linked invoice. */
export function invoiceOrderStatusLabel(
  status: InvoiceStatus,
  dueDate: string | null,
  today: string,
): string {
  if (status === "draft") return "Utkast";
  if (status === "void") return "Makulerad";
  if (status === "paid") return "Betald";
  if (status === "issued" && dueDate && dueDate < today) return "Förfallen";
  return "Utfärdad";
}

export function invoicePaymentReferenceLine(
  invoiceNumber: string | null | undefined,
  language: "sv" | "en" = "sv",
): string | null {
  const number = invoiceNumber?.trim();
  if (!number) return null;
  if (language === "en") {
    return `Please use invoice number ${number} as the payment reference.`;
  }
  return `Ange fakturanummer ${number} som meddelande vid betalning.`;
}

export function daysSinceDue(dueDate: string | null, today: string): number | null {
  if (!dueDate) return null;
  return calendarDaysBetween(dueDate, today);
}

export function invoiceIssuedOn(invoice: InvoiceStatusFields): string | null {
  if (invoice.issued_at) {
    const key = stockholmDateKey(invoice.issued_at);
    if (key) return key;
  }
  return invoice.invoice_date ?? null;
}

export function latestInvoiceSend<T extends InvoiceSendFields>(sends: T[]): T | null {
  if (sends.length === 0) return null;
  return [...sends].sort((a, b) => b.sent_at.localeCompare(a.sent_at))[0] ?? null;
}

export function invoiceWasSent(sends: InvoiceSendFields[]): boolean {
  return sends.some((send) => send.status === "sent");
}

/** Issued invoice with no successful send, two calendar days after it was issued. */
export function invoiceSendIsLate(
  invoice: InvoiceStatusFields,
  sends: InvoiceSendFields[],
  today: string,
): boolean {
  if (invoice.status !== "issued") return false;
  if (invoiceWasSent(sends)) return false;
  const issuedOn = invoiceIssuedOn(invoice);
  if (!issuedOn) return false;
  const days = calendarDaysBetween(issuedOn, today);
  return days != null && days >= INVOICE_SEND_DEADLINE_DAYS;
}

export function formatStockholmDate(iso: string): string {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Date(`${iso}T12:00:00Z`) : new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: STOCKHOLM,
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(date);
}
