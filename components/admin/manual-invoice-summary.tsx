import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { summarizeInvoice } from "@/lib/invoice-total";
import { formatCurrency } from "@/lib/invoice-utils";
import { dueDateDistanceLabel, formatStockholmDate, stockholmToday } from "@/lib/invoices/status";
import { cn } from "@/lib/utils";
import type { InvoiceData } from "@/types/invoice";

const cardClass =
  "rounded-xl border border-gray-200 bg-white p-6 text-gray-900 shadow-sm dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100";

function money(amount: number, currency: string) {
  return formatCurrency(amount, currency || "SEK");
}

function splitBillTo(name: string): { company: string; contact: string } {
  const [company, ...rest] = name.split(" – ");
  return { company: company?.trim() ?? "", contact: rest.join(" – ").trim() };
}

export function ManualInvoiceSummary({
  orderRowId,
  status,
  invoice,
}: {
  orderRowId: string;
  status: string;
  invoice: InvoiceData;
}) {
  const summary = summarizeInvoice(invoice);
  const today = stockholmToday();
  const customer = splitBillTo(invoice.toName || "");
  const address = [invoice.toAddress, [invoice.toPostalCode, invoice.toCity].filter(Boolean).join(" ")]
    .filter(Boolean)
    .join(", ");
  const bottles = summary.lines.reduce((sum, line) => sum + line.quantity, 0);
  const dueDistance = dueDateDistanceLabel(invoice.dueDate || null, today);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-2">
          <Link
            href={`/admin/b2b-orders?tab=orders&order=${orderRowId}`}
            className="text-sm text-muted-foreground underline-offset-2 hover:underline"
          >
            Ordrar
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold text-foreground">{invoice.invoiceNumber || "Manuell faktura"}</h1>
            <Badge variant="outline" className="normal-case border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100">
              {status || "Manuell faktura"}
            </Badge>
          </div>
          <p className="max-w-xl text-sm text-muted-foreground">
            Historisk manuell faktura. Den är inte kopplad till en faktura i det nya flödet, så den kan inte utfärdas eller skickas härifrån.
          </p>
        </div>
        <p className="text-2xl font-bold tabular-nums text-foreground">{money(summary.total, summary.currency)}</p>
      </div>

      <section className={cardClass}>
        <h2 className="mb-3 text-lg font-bold">Kund</h2>
        <dl className="grid gap-3 sm:grid-cols-2">
          <Field label="Företag" value={customer.company} />
          <Field label="Kontaktperson" value={customer.contact} />
          <Field label="Adress" value={address} />
          <Field label="E-post" value={invoice.toEmail || ""} />
        </dl>
      </section>

      <section className={cardClass}>
        <h2 className="mb-3 text-lg font-bold">Datum</h2>
        <dl className="grid gap-3 sm:grid-cols-2">
          <Field label="Fakturadatum" value={invoice.date ? formatStockholmDate(invoice.date) : ""} />
          <Field label="Förfallodatum" value={invoice.dueDate ? formatStockholmDate(invoice.dueDate) : ""} />
          <Field label="Betalningsvillkor" value={invoice.paymentTerms || ""} />
          <Field label="Till förfallodatum" value={dueDistance ?? ""} />
        </dl>
      </section>

      <section className={cardClass}>
        <h2 className="mb-3 text-lg font-bold">
          Rader
          <span className="ml-2 text-sm font-normal text-muted-foreground">
            {summary.lines.length} {summary.lines.length === 1 ? "rad" : "rader"} ·{" "}
            {new Intl.NumberFormat("sv-SE").format(bottles)} {bottles === 1 ? "flaska" : "flaskor"}
          </span>
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 text-left text-xs text-muted-foreground dark:border-zinc-700">
                <th className="py-2 pr-3 font-medium">Vin</th>
                <th className="py-2 pr-3 text-right font-medium">Antal</th>
                <th className="py-2 pr-3 text-right font-medium">À-pris exkl. moms</th>
                <th className="py-2 text-right font-medium">Radsumma</th>
              </tr>
            </thead>
            <tbody>
              {summary.lines.map((line) => (
                <tr key={line.id} className="border-b border-gray-100 last:border-0 dark:border-zinc-800">
                  <td className="py-3 pr-3">
                    {line.description}
                    {line.discount > 0 ? (
                      <span className="mt-1 block text-xs text-muted-foreground">
                        Rabatt −{money(line.discount, summary.currency)}
                      </span>
                    ) : null}
                  </td>
                  <td className="py-3 pr-3 text-right tabular-nums">{line.quantity}</td>
                  <td className="py-3 pr-3 text-right tabular-nums">{money(line.unitPrice, summary.currency)}</td>
                  <td className="py-3 text-right tabular-nums">{money(line.lineTotal, summary.currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <dl className="mt-4 ml-auto grid max-w-xs gap-1 text-sm">
          {summary.lineDiscount > 0 ? (
            <Sum label="Rabatt (rader)" value={`−${money(summary.lineDiscount, summary.currency)}`} />
          ) : null}
          {summary.invoiceDiscount > 0 ? (
            <Sum label="Fakturarabatt" value={`−${money(summary.invoiceDiscount, summary.currency)}`} />
          ) : null}
          <Sum label="Exkl. moms" value={money(summary.exVat, summary.currency)} />
          <Sum label={`Moms (${summary.taxRate}%)`} value={money(summary.vat, summary.currency)} />
          <Sum label="Totalt" value={money(summary.total, summary.currency)} strong />
        </dl>
      </section>
    </div>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-1 text-sm">{value || "—"}</dd>
    </div>
  );
}

function Sum({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={cn("flex justify-between gap-6", strong && "font-bold")}>
      <dt>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}
