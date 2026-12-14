/** Labels for the customer-facing invoice document (preview + PDF + email). */

export type InvoiceLanguage = "sv" | "en";

export function parseInvoiceLanguage(value: unknown): InvoiceLanguage {
  return value === "en" ? "en" : "sv";
}

export type InvoiceDocumentCopy = {
  title: string;
  invoiceNumber: string;
  invoiceNumberMissing: string;
  date: string;
  dueDate: string;
  deliveryDate: string;
  from: string;
  billTo: string;
  shipTo: string;
  sameAsBillTo: string;
  contact: string;
  orgNumber: string;
  vatNumber: string;
  exciseNumber: string;
  paymentInfo: string;
  clearingNumber: string;
  accountNumber: string;
  reference: string;
  paymentTerms: string;
  paymentTermsDays: (days: number) => string;
  paymentReference: (invoiceNumber: string) => string;
  description: string;
  quantity: string;
  price: string;
  currency: string;
  discount: string;
  discountPercent: (value: number) => string;
  amount: string;
  vat: string;
  rate: string;
  totalExclVat: string;
  totalExclVatAfterDiscount: string;
  shipping: string;
  taxRate: string;
  totalInclVat: string;
  notes: string;
  statusDraft: string;
  statusVoid: string;
  statusPaid: string;
  emailGreeting: string;
  emailBody: (invoiceNumber: string, amount: string) => string;
  emailDue: (due: string) => string;
  emailSignOff: string;
  emailSubject: (invoiceNumber: string) => string;
  numberLocale: string;
  dateLocale: string;
};

const SV: InvoiceDocumentCopy = {
  title: "Faktura",
  invoiceNumber: "Fakturanummer",
  invoiceNumberMissing: "Fakturanummer: saknas (utkast)",
  date: "Datum",
  dueDate: "Förfallodatum",
  deliveryDate: "Leveransdatum",
  from: "Från",
  billTo: "Fakturera till",
  shipTo: "Leveransadress",
  sameAsBillTo: "Samma som fakturaadress",
  contact: "Kontakt",
  orgNumber: "Org.nr",
  vatNumber: "Momsreg.nr",
  exciseNumber: "Punktskattenummer",
  paymentInfo: "Betalningsinformation",
  clearingNumber: "Clearingnummer",
  accountNumber: "Kontonummer",
  reference: "Referens",
  paymentTerms: "Betalningsvillkor",
  paymentTermsDays: (days) => `${days} dagar`,
  paymentReference: (invoiceNumber) =>
    `Ange fakturanummer ${invoiceNumber} som meddelande vid betalning.`,
  description: "Beskrivning",
  quantity: "Antal",
  price: "Pris",
  currency: "Valuta",
  discount: "Rabatt",
  discountPercent: (value) => `Rabatt (${value}%)`,
  amount: "Belopp",
  vat: "Moms",
  rate: "Kurs",
  totalExclVat: "Total exkl. moms",
  totalExclVatAfterDiscount: "Total exkl. moms efter rabatt",
  shipping: "Frakt / hantering",
  taxRate: "Momssats",
  totalInclVat: "Total inkl. moms",
  notes: "Anteckningar",
  statusDraft: "UTKAST",
  statusVoid: "MAKULERAD",
  statusPaid: "BETALD",
  emailGreeting: "Hej,",
  emailBody: (invoiceNumber, amount) =>
    `Bifogat finns faktura ${invoiceNumber} på ${amount}.`,
  emailDue: (due) => `Förfallodatum: ${due}.`,
  emailSignOff: "Vänliga hälsningar",
  emailSubject: (invoiceNumber) => `Faktura ${invoiceNumber}`,
  numberLocale: "sv-SE",
  dateLocale: "sv-SE",
};

const EN: InvoiceDocumentCopy = {
  title: "Invoice",
  invoiceNumber: "Invoice number",
  invoiceNumberMissing: "Invoice number: missing (draft)",
  date: "Date",
  dueDate: "Due date",
  deliveryDate: "Delivery date",
  from: "From",
  billTo: "Bill to",
  shipTo: "Ship to",
  sameAsBillTo: "Same as bill to",
  contact: "Contact",
  orgNumber: "Org. no.",
  vatNumber: "VAT no.",
  exciseNumber: "Excise number",
  paymentInfo: "Payment details",
  clearingNumber: "Clearing number",
  accountNumber: "Account number",
  reference: "Reference",
  paymentTerms: "Payment terms",
  paymentTermsDays: (days) => `${days} days`,
  paymentReference: (invoiceNumber) =>
    `Please use invoice number ${invoiceNumber} as the payment reference.`,
  description: "Description",
  quantity: "Qty",
  price: "Price",
  currency: "Currency",
  discount: "Discount",
  discountPercent: (value) => `Discount (${value}%)`,
  amount: "Amount",
  vat: "VAT",
  rate: "Rate",
  totalExclVat: "Total excl. VAT",
  totalExclVatAfterDiscount: "Total excl. VAT after discount",
  shipping: "Shipping / handling",
  taxRate: "VAT rate",
  totalInclVat: "Total incl. VAT",
  notes: "Notes",
  statusDraft: "DRAFT",
  statusVoid: "VOID",
  statusPaid: "PAID",
  emailGreeting: "Hello,",
  emailBody: (invoiceNumber, amount) =>
    `Please find invoice ${invoiceNumber} for ${amount} attached.`,
  emailDue: (due) => `Due date: ${due}.`,
  emailSignOff: "Kind regards",
  emailSubject: (invoiceNumber) => `Invoice ${invoiceNumber}`,
  numberLocale: "en-GB",
  dateLocale: "en-GB",
};

export function invoiceDocumentCopy(language: InvoiceLanguage): InvoiceDocumentCopy {
  return language === "en" ? EN : SV;
}

export function formatInvoiceCurrency(
  amount: number,
  currency: string,
  language: InvoiceLanguage,
): string {
  const copy = invoiceDocumentCopy(language);
  return new Intl.NumberFormat(copy.numberLocale, {
    style: "currency",
    currency,
  }).format(amount);
}

export function formatInvoiceDate(
  dateString: string,
  language: InvoiceLanguage,
): string {
  if (!dateString) return "";
  const copy = invoiceDocumentCopy(language);
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return dateString;
  return new Intl.DateTimeFormat(copy.dateLocale, {
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(date);
}
