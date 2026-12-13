import {
  resolveCompanyExciseNumber,
  resolveCompanyOrgNumber,
  resolveCompanyVatNumber,
} from "@/lib/invoice-sender-constants";
import type { InvoiceData } from "@/types/invoice";

type InvoiceSenderDefaultsLike = {
  company_name?: string | null;
  company_logo?: string | null;
  company_details?: string | null;
  org_number?: string | null;
  vat_number?: string | null;
  excise_number?: string | null;
  from_name?: string | null;
  from_email?: string | null;
  from_address?: string | null;
  from_postal_code?: string | null;
  from_city?: string | null;
  from_country?: string | null;
  clearing_number?: string | null;
  account_number?: string | null;
  payment_terms?: string | null;
  default_footer?: string | null;
};

/** Same en dash the admin invoice form uses between name parts. */
export const B2B_NAME_DASH = " – ";

/** Admin invoice form default when sender defaults have no footer. */
export const INVOICE_FOOTER_FALLBACK = "Thank you for your business!";

/** Admin invoice form starts with a separate ship-to until the user checks the box. */
export const DEFAULT_SHIP_TO_SAME_AS_BILL_TO = false;

/**
 * Draft order id. Must not look like YYYY-NNN or INV-digits.
 * Matches `b2b_draft_order_id` in the database.
 */
export function draftB2bOrderId(invoiceId: string): string {
  return `utkast-${invoiceId.slice(0, 8)}`;
}

/** "Företag – Kontaktperson". Company alone when there is no contact. */
export function formatB2bBillToName(
  companyName: string | null | undefined,
  contactName: string | null | undefined,
): string {
  const company = companyName?.trim() ?? "";
  const contact = contactName?.trim() ?? "";
  if (company && contact) return `${company}${B2B_NAME_DASH}${contact}`;
  return company || contact;
}

/** "Vin årgång – Producent". Matches the admin "add wine" line. */
export function formatB2bLineDescription(
  wineName: string | null | undefined,
  vintage: string | null | undefined,
  producerName: string | null | undefined,
): string {
  const wine = wineName?.trim() ?? "";
  const year = vintage?.trim() ?? "";
  const head = [wine, year].filter((part) => part.length > 0).join(" ");
  const producer = producerName?.trim() ?? "";
  if (!head) return producer;
  if (!producer) return head;
  return `${head}${B2B_NAME_DASH}${producer}`;
}

/**
 * Description shown on an invoice or delivery note.
 * Lines already stored as "Vin årgång – Producent" are left as-is.
 * Older lines that keep vintage in its own column still append it.
 */
export function displayInvoiceLineDescription(
  description: string,
  vintage: string | null | undefined,
): string {
  const text = description.trim();
  const year = vintage?.trim() ?? "";
  if (!year || text.includes(year)) return text;
  return `${text} ${year}`.trim();
}

type SenderDefaultsFields = Pick<
  InvoiceData,
  | "companyName"
  | "companyLogo"
  | "companyDetails"
  | "companyOrgNumber"
  | "companyVatNumber"
  | "companyExciseNumber"
  | "fromName"
  | "fromEmail"
  | "fromAddress"
  | "fromPostalCode"
  | "fromCity"
  | "fromCountry"
  | "clearingNumber"
  | "accountNumber"
  | "paymentTerms"
  | "footer"
>;

/** Sender block the admin invoice form applies when defaults load. */
export function applySenderDefaultsToInvoice(
  defaults: InvoiceSenderDefaultsLike | null,
): Partial<SenderDefaultsFields> {
  if (!defaults) return {};
  return {
    companyName: defaults.company_name ?? "",
    companyLogo: defaults.company_logo ?? "",
    companyDetails: defaults.company_details ?? "",
    companyOrgNumber: resolveCompanyOrgNumber(defaults.org_number),
    companyVatNumber: resolveCompanyVatNumber(defaults.vat_number),
    companyExciseNumber: resolveCompanyExciseNumber(defaults.excise_number),
    fromName: defaults.from_name ?? "",
    fromEmail: defaults.from_email ?? "",
    fromAddress: defaults.from_address ?? "",
    fromPostalCode: defaults.from_postal_code ?? "",
    fromCity: defaults.from_city ?? "",
    fromCountry: defaults.from_country ?? "",
    clearingNumber: defaults.clearing_number ?? "",
    accountNumber: defaults.account_number ?? "",
    paymentTerms: defaults.payment_terms ?? "",
    footer: defaults.default_footer || INVOICE_FOOTER_FALLBACK,
  };
}
