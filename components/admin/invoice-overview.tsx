"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { InvoiceOverviewActions } from "@/components/admin/invoice-overview-actions";
import { Badge } from "@/components/ui/badge";
import type { SavedInvoice } from "@/lib/invoices/drafts";
import type { InvoiceOverview as InvoiceOverviewData } from "@/lib/invoices/overview";
import { formatCurrency } from "@/lib/invoice-utils";
import {
  dueDateDistanceLabel,
  formatStockholmDate,
  invoiceBadgeLabel,
  stockholmToday,
} from "@/lib/invoices/status";
import { cn } from "@/lib/utils";

const cardClass =
  "rounded-xl border border-gray-200 bg-white p-6 text-gray-900 shadow-sm dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100";

const badgeClass: Record<string, string> = {
  Utkast: "border-gray-300 bg-gray-50 text-gray-700 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-200",
  Utfärdad: "border-blue-300 bg-blue-50 text-blue-800 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-200",
  Skickad: "border-sky-300 bg-sky-50 text-sky-800 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-200",
  "Delvis betald": "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100",
  Betald: "border-green-300 bg-green-50 text-green-800 dark:border-green-800 dark:bg-green-950/40 dark:text-green-200",
  Förfallen: "border-red-300 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200",
  "Förfallen · Delvis betald": "border-red-300 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200",
  Makulerad: "border-zinc-300 bg-zinc-100 text-zinc-600 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-300",
};

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function customerOf(invoice: SavedInvoice) {
  const snap = invoice.recipient_snapshot;
  const record = snap && typeof snap === "object" && !Array.isArray(snap) ? snap : null;
  const contactRaw = record?.primary_contact;
  const contact = contactRaw && typeof contactRaw === "object" && !Array.isArray(contactRaw) ? contactRaw : null;
  const live = invoice.recipient;
  const company = text(record?.company_name) || live?.company_name || "";
  const org = text(record?.org_number) || live?.org_number || "";
  const address = text(record?.address) || live?.address || "";
  const postal = text(record?.postal_code) || live?.postal_code || "";
  const city = text(record?.city) || live?.city || "";
  const contactName = text(contact && "name" in contact ? contact.name : null) || live?.primary_contact?.name || "";
  const email =
    text(contact && "email" in contact ? contact.email : null) ||
    text(record?.email) ||
    live?.primary_contact?.email ||
    live?.email ||
    "";
  return { company, org, address, postal, city, contactName, email };
}

function money(ore: number, currency: string) {
  return formatCurrency(ore / 100, currency || "SEK");
}

function sendMethod(method: SavedInvoice["sends"][number]["method"]) {
  return method === "email_pact" ? "Mejl från PACT" : "Manuellt";
}

function sendStatus(status: SavedInvoice["sends"][number]["status"]) {
  if (status === "sent") return "Skickad";
  if (status === "bounced") return "Studsade";
  return "Misslyckades";
}

export function InvoiceOverview({ data }: { data: InvoiceOverviewData }) {
  const router = useRouter();
  const [invoice, setInvoice] = useState(data.invoice);
  const today = stockholmToday();

  useEffect(() => {
    setInvoice(data.invoice);
  }, [data.invoice]);

  const onUpdated = (next: SavedInvoice) => {
    setInvoice(next);
    router.refresh();
  };

  const badge = invoiceBadgeLabel(invoice, invoice.sends, today);
  const customer = customerOf(invoice);
  const currency = invoice.currency || "SEK";
  const dueDistance = dueDateDistanceLabel(invoice.due_date, today);
  const paid = invoice.paid_amount_ore ?? 0;
  const remaining = invoice.total_ore - paid;
  const lines = [...invoice.lines].sort((a, b) => a.position - b.position);
  const bottles = lines.reduce((sum, line) => sum + line.quantity, 0);
  const sends = [...invoice.sends].sort((a, b) => b.sent_at.localeCompare(a.sent_at));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-2">
          <Link href="/admin/b2b-orders?tab=invoices" className="text-sm text-muted-foreground underline-offset-2 hover:underline">
            Fakturor
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold text-foreground">{invoice.invoice_number ?? "Utkast"}</h1>
            <Badge variant="outline" className={cn("normal-case", badgeClass[badge])}>
              {badge}
            </Badge>
          </div>
        </div>
        <p className="text-2xl font-bold tabular-nums text-foreground">{money(invoice.total_ore, currency)}</p>
      </div>

      <InvoiceOverviewActions invoice={invoice} onUpdated={onUpdated} />

      <section className={cardClass}>
        <h2 className="mb-3 text-lg font-bold">Kund</h2>
        <dl className="grid gap-3 sm:grid-cols-2">
          <Field label="Företag" value={customer.company} />
          <Field label="Kontaktperson" value={customer.contactName} />
          <Field label="Adress" value={[customer.address, [customer.postal, customer.city].filter(Boolean).join(" ")].filter(Boolean).join(", ")} />
          <Field label="E-post" value={customer.email} />
          <Field label="Org.nr" value={customer.org} />
        </dl>
      </section>

      <section className={cardClass}>
        <h2 className="mb-3 text-lg font-bold">Datum</h2>
        <dl className="grid gap-3 sm:grid-cols-2">
          <Field label="Fakturadatum" value={invoice.invoice_date ? formatStockholmDate(invoice.invoice_date) : ""} />
          <Field label="Leveransdatum" value={invoice.delivery_date ? formatStockholmDate(invoice.delivery_date) : ""} />
          <Field label="Förfallodatum" value={invoice.due_date ? formatStockholmDate(invoice.due_date) : ""} />
          <Field label="Betalningsvillkor" value={`${invoice.payment_terms_days} dagar`} />
          <Field
            label="Fakturans språk"
            value={invoice.language === "en" ? "English" : "Svenska"}
          />
          <Field label="Till förfallodatum" value={dueDistance ?? ""} />
        </dl>
      </section>

      <section className={cardClass}>
        <h2 className="mb-3 text-lg font-bold">
          Rader
          <span className="ml-2 text-sm font-normal text-muted-foreground">
            {lines.length} {lines.length === 1 ? "rad" : "rader"} · {new Intl.NumberFormat("sv-SE").format(bottles)}{" "}
            {bottles === 1 ? "flaska" : "flaskor"}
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
              {lines.map((line) => (
                <tr key={line.id} className="border-b border-gray-100 last:border-0 dark:border-zinc-800">
                  <td className="py-3 pr-3">{line.description}</td>
                  <td className="py-3 pr-3 text-right tabular-nums">{line.quantity}</td>
                  <td className="py-3 pr-3 text-right tabular-nums">{money(line.unit_price_ore, currency)}</td>
                  <td className="py-3 text-right tabular-nums">{money(line.line_total_ore, currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <dl className="mt-4 ml-auto grid max-w-xs gap-1 text-sm">
          {invoice.discount_value > 0 ? (
            <Sum
              label={
                invoice.discount_type === "percentage"
                  ? `Rabatt (${invoice.discount_value}%)`
                  : "Rabatt"
              }
              value={`−${money(
                invoice.discount_type === "percentage"
                  ? Math.round(
                      invoice.lines.reduce((sum, line) => sum + line.line_total_ore, 0) *
                        invoice.discount_value /
                        100,
                    )
                  : Math.round(invoice.discount_value * 100),
                currency,
              )}`}
            />
          ) : null}
          <Sum label="Exkl. moms" value={money(invoice.subtotal_ore, currency)} />
          <Sum label="Moms" value={money(invoice.vat_ore, currency)} />
          <Sum label="Totalt" value={money(invoice.total_ore, currency)} strong />
        </dl>
      </section>

      <section className={cardClass}>
        <h2 className="mb-3 text-lg font-bold">Skickad</h2>
        {sends.length === 0 ? (
          <p className="text-sm text-muted-foreground">Ej skickad</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200 text-left text-xs text-muted-foreground dark:border-zinc-700">
                  <th className="py-2 pr-3 font-medium">Datum</th>
                  <th className="py-2 pr-3 font-medium">Mottagare</th>
                  <th className="py-2 pr-3 font-medium">Metod</th>
                  <th className="py-2 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {sends.map((send) => (
                  <tr key={send.id} className="border-b border-gray-100 last:border-0 dark:border-zinc-800">
                    <td className="py-3 pr-3">{formatStockholmDate(send.sent_at)}</td>
                    <td className="py-3 pr-3">{send.sent_to.join(", ")}</td>
                    <td className="py-3 pr-3">{sendMethod(send.method)}</td>
                    <td className="py-3">{sendStatus(send.status)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className={cardClass}>
        <h2 className="mb-3 text-lg font-bold">Betalning</h2>
        {invoice.paid_at == null && invoice.paid_amount_ore == null ? (
          <p className="text-sm text-muted-foreground">Ingen betalning bokförd</p>
        ) : (
          <dl className="grid gap-3 sm:grid-cols-2">
            <Field label="Betald" value={invoice.paid_at ? formatStockholmDate(invoice.paid_at) : ""} />
            <Field label="Belopp" value={invoice.paid_amount_ore != null ? money(invoice.paid_amount_ore, currency) : ""} />
            <Field label="Referens" value={invoice.payment_reference ?? ""} />
            <Field label="Anteckning" value={invoice.payment_note ?? ""} />
            {remaining > 0 && invoice.status !== "void" ? (
              <Field label="Kvar att betala" value={money(remaining, currency)} />
            ) : null}
          </dl>
        )}
      </section>

      <section className={cardClass}>
        <h2 className="mb-3 text-lg font-bold">Lager</h2>
        {data.allocations.length === 0 ? (
          <p className="text-sm text-muted-foreground">Ingen lagerallokering.</p>
        ) : (
          <ul className="space-y-3 text-sm">
            {lines.map((line) => {
              const rows = data.allocations.filter((row) => row.invoiceLineId === line.id);
              if (rows.length === 0) return null;
              return (
                <li key={line.id}>
                  <p className="font-medium">{line.description}</p>
                  <ul className="mt-1 space-y-1 text-muted-foreground">
                    {rows.map((row) => (
                      <li key={row.id}>
                        {row.palletName}: {row.quantity} flaskor
                        {row.vintage ? ` (${row.vintage})` : ""}
                        {row.restored ? " · återförd" : ""}
                      </li>
                    ))}
                  </ul>
                </li>
              );
            })}
            {data.allocations
              .filter((row) => !row.invoiceLineId || !lines.some((line) => line.id === row.invoiceLineId))
              .map((row) => (
                <li key={row.id} className="text-muted-foreground">
                  {row.palletName}: {row.quantity} flaskor
                  {row.restored ? " · återförd" : ""}
                </li>
              ))}
          </ul>
        )}
        {data.exemptions.length > 0 ? (
          <div className="mt-4">
            <h3 className="text-sm font-medium">Undantag</h3>
            <ul className="mt-2 space-y-2 text-sm text-muted-foreground">
              {data.exemptions.map((row) => (
                <li key={row.wineId}>
                  {row.wineLabel}: {row.quantity} flaskor. {row.reason}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>

      <section className={cardClass}>
        <h2 className="mb-3 text-lg font-bold">Order</h2>
        {data.order ? (
          <p className="text-sm">
            <Link href={`/admin/b2b-orders?order=${data.order.id}`} className="font-medium underline-offset-2 hover:underline">
              {data.order.orderId}
            </Link>
            {data.order.status ? <span className="text-muted-foreground"> · {data.order.status}</span> : null}
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">Ingen kopplad order.</p>
        )}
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
