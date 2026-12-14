"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { listSavedInvoicesAction } from "@/lib/actions/invoices";
import type { SavedInvoice } from "@/lib/invoices/drafts";
import {
  daysSinceDue,
  formatStockholmDate,
  invoiceBadgeLabel,
  invoiceMatchesAdminFilter,
  invoiceSendIsLate,
  latestInvoiceSend,
  stockholmToday,
  type InvoiceAdminFilter,
} from "@/lib/invoices/status";
import { formatCurrency } from "@/lib/invoice-utils";
import { cn } from "@/lib/utils";

const FILTERS: { id: InvoiceAdminFilter; label: string }[] = [
  { id: "draft", label: "Utkast" },
  { id: "unpaid", label: "Utfärdad/obetald" },
  { id: "overdue", label: "Förfallen" },
  { id: "paid", label: "Betald" },
  { id: "void", label: "Makulerad" },
];

function sendLabel(invoice: SavedInvoice): string {
  const latest = latestInvoiceSend(invoice.sends);
  if (!latest || latest.status === "failed") return "Ej skickad";
  const when = formatStockholmDate(latest.sent_at);
  const who = latest.sent_to.join(", ");
  if (latest.status === "bounced") return `Studsade ${when} till ${who}`;
  return `Skickad ${when} till ${who}`;
}

export function InvoiceList() {
  const router = useRouter();
  const [invoices, setInvoices] = useState<SavedInvoice[]>([]);
  const [filter, setFilter] = useState<InvoiceAdminFilter>("unpaid");
  const [loading, setLoading] = useState(true);
  const today = stockholmToday();

  const load = useCallback(() => {
    setLoading(true);
    listSavedInvoicesAction()
      .then((result) => {
        setInvoices(result.ok ? result.data : []);
      })
      .catch(() => setInvoices([]))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const rows = invoices.filter((invoice) => invoiceMatchesAdminFilter(invoice, filter, today));

  return (
    <div className="flex flex-col rounded-xl border border-gray-200 bg-white p-6 text-gray-900 shadow-sm dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-lg font-bold">Fakturor</h2>
        <button
          type="button"
          onClick={load}
          className="min-h-[44px] rounded-lg border border-gray-200 px-3 text-xs font-medium dark:border-zinc-700"
        >
          Uppdatera
        </button>
      </div>
      <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Filter">
        {FILTERS.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={filter === item.id}
            onClick={() => setFilter(item.id)}
            className={cn(
              "min-h-[44px] rounded-lg px-3 text-xs font-medium",
              filter === item.id
                ? "bg-gray-900 text-white dark:bg-zinc-50 dark:text-zinc-900"
                : "border border-gray-200 bg-white text-gray-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100",
            )}
          >
            {item.label}
          </button>
        ))}
      </div>
      {filter === "overdue" ? (
        <p className="mb-3 text-xs text-muted-foreground">
          Utfärdade fakturor med passerat förfallodatum som inte är fullt betalda.
        </p>
      ) : null}
      <div className="overflow-x-auto rounded-xl border border-gray-200 dark:border-zinc-700">
        {loading ? (
          <p className="p-6 text-sm text-muted-foreground">Laddar fakturor…</p>
        ) : rows.length === 0 ? (
          <p className="p-6 text-sm text-muted-foreground">Inga fakturor i det här filtret.</p>
        ) : (
          <table className="w-full">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50 text-left text-xs font-medium text-muted-foreground dark:border-zinc-700 dark:bg-zinc-800">
                <th className="p-3">Nummer</th>
                <th className="p-3">Kund</th>
                <th className="p-3">Status</th>
                <th className="p-3 text-right">Belopp</th>
                <th className="p-3">Förfallodatum</th>
                <th className="p-3">Dagar</th>
                <th className="p-3">Utskick</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((invoice) => {
                const late = invoiceSendIsLate(invoice, invoice.sends, today);
                const days = daysSinceDue(invoice.due_date, today);
                return (
                  <tr
                    key={invoice.id}
                    role="link"
                    tabIndex={0}
                    onClick={() => router.push(`/admin/invoices/${invoice.id}`)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        router.push(`/admin/invoices/${invoice.id}`);
                      }
                    }}
                    className={cn(
                      "cursor-pointer border-b border-gray-100 last:border-0 hover:bg-gray-50 dark:border-zinc-800 dark:hover:bg-zinc-800/60",
                      late && "bg-amber-50 dark:bg-amber-950/30",
                    )}
                  >
                    <td className="p-3">
                      <Link
                        href={`/admin/invoices/${invoice.id}`}
                        className="inline-flex min-h-[44px] items-center text-left text-sm font-medium underline-offset-2 hover:underline"
                      >
                        {invoice.invoice_number ?? "Utkast"}
                      </Link>
                    </td>
                    <td className="p-3 text-sm">{invoice.recipient?.company_name || "—"}</td>
                    <td className="p-3 text-sm">{invoiceBadgeLabel(invoice, invoice.sends, today)}</td>
                    <td className="p-3 text-right text-sm">
                      {formatCurrency(invoice.total_ore / 100, invoice.currency || "SEK")}
                    </td>
                    <td className="p-3 text-sm">{invoice.due_date ? formatStockholmDate(invoice.due_date) : "—"}</td>
                    <td className="p-3 text-sm">
                      {days != null && days > 0 ? `${days} dagar sedan förfallodatum` : "—"}
                    </td>
                    <td className="p-3 text-sm">
                      {sendLabel(invoice)}
                      {late ? (
                        <span className="mt-1 block text-xs font-medium text-amber-800 dark:text-amber-200">
                          Ej skickad på 2 dagar
                        </span>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
