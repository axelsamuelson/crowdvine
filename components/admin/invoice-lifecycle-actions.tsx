"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  markInvoicePaidAction,
  markInvoiceSentAction,
  previewInvoiceSendAction,
  sendInvoiceAction,
  unmarkInvoicePaidAction,
} from "@/lib/actions/invoices";
import type { SavedInvoice } from "@/lib/invoices/drafts";
import type { InvoiceEmailPreview } from "@/lib/invoices/send";
import {
  invoiceDisplayStatus,
  isPartialPayment,
  statusAfterPayment,
  stockholmToday,
} from "@/lib/invoices/status";
import { formatCurrency } from "@/lib/invoice-utils";
import { sekToOre } from "@/lib/invoices/money";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

const fieldClass =
  "mt-1 min-h-[44px] w-full rounded-md border border-input bg-background px-3 text-sm text-foreground";

function parseSek(value: string): number {
  const normalized = value.trim().replace(/\s/g, "").replace(",", ".");
  const amount = Number(normalized);
  if (!Number.isFinite(amount) || amount < 0) {
    throw new Error("Ogiltigt belopp");
  }
  return amount;
}

function sekInput(ore: number): string {
  return (ore / 100).toFixed(2);
}

export function InvoiceLifecycleActions({
  invoice,
  onUpdated,
}: {
  invoice: SavedInvoice;
  onUpdated: (invoice: SavedInvoice) => void;
}) {
  const today = stockholmToday();
  const partial = isPartialPayment(invoice);
  const canPay = invoice.status === "issued";
  const canUndo = invoice.status === "paid" || partial;
  const canSend = invoice.status === "issued" || invoice.status === "paid";
  const [payOpen, setPayOpen] = useState(false);
  const [sendOpen, setSendOpen] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [paidAt, setPaidAt] = useState(today);
  const [amount, setAmount] = useState(sekInput(invoice.total_ore));
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [preview, setPreview] = useState<InvoiceEmailPreview | null>(null);
  const [to, setTo] = useState("");
  const [cc, setCc] = useState("");
  const [message, setMessage] = useState("");
  const [sentAt, setSentAt] = useState(today);
  const [sentTo, setSentTo] = useState("");

  const openPay = () => {
    setPaidAt(today);
    setAmount(sekInput(invoice.total_ore));
    setReference(invoice.payment_reference ?? "");
    setNote("");
    setPayOpen(true);
  };

  const openSend = async () => {
    setBusy(true);
    try {
      const result = await previewInvoiceSendAction(invoice.id);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setPreview(result.data);
      setTo(result.data.to.join(", "));
      setCc(result.data.cc.join(", "));
      setMessage(result.data.message);
      setSendOpen(true);
    } finally {
      setBusy(false);
    }
  };

  const openManual = () => {
    setSentAt(today);
    setSentTo(preview?.to.join(", ") ?? invoice.recipient?.primary_contact?.email ?? invoice.recipient?.email ?? "");
    setManualOpen(true);
  };

  let payHint = "";
  try {
    const next = statusAfterPayment(sekToOre(parseSek(amount)), invoice.total_ore);
    payHint = next === "paid"
      ? "Beloppet täcker fakturan. Status blir betald."
      : "Delvis betald. Status förblir utfärdad.";
  } catch {
    payHint = "";
  }

  const submitPay = async () => {
    setBusy(true);
    try {
      const result = await markInvoicePaidAction({
        invoiceId: invoice.id,
        paidAt,
        amountSek: parseSek(amount),
        reference,
        note,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setPayOpen(false);
      onUpdated(result.data);
      toast.success(
        result.data.status === "paid" ? "Fakturan är markerad som betald." : "Delbetalningen är bokförd.",
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Kunde inte bokföra betalningen");
    } finally {
      setBusy(false);
    }
  };

  const undoPay = async () => {
    if (!window.confirm("Ångra betalningen och sätta fakturan till utfärdad?")) return;
    setBusy(true);
    try {
      const result = await unmarkInvoicePaidAction(invoice.id);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      onUpdated(result.data);
      toast.success("Betalningen är ångrad.");
    } finally {
      setBusy(false);
    }
  };

  const submitSend = async () => {
    setBusy(true);
    try {
      const result = await sendInvoiceAction({
        invoiceId: invoice.id,
        to,
        cc,
        message,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setSendOpen(false);
      onUpdated(result.data);
      toast.success("Fakturan är skickad.");
    } finally {
      setBusy(false);
    }
  };

  const submitManual = async () => {
    setBusy(true);
    try {
      const result = await markInvoiceSentAction({
        invoiceId: invoice.id,
        sentAt,
        sentTo,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setManualOpen(false);
      onUpdated(result.data);
      toast.success("Fakturan är markerad som skickad.");
    } finally {
      setBusy(false);
    }
  };

  const btn =
    "min-h-[44px] h-auto shrink-0 rounded-lg px-3.5 text-xs font-medium";

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-muted/40 p-3 dark:border-zinc-700 dark:bg-[#1C1C1F]">
      <p className="text-sm font-medium text-foreground">
        {invoice.invoice_number ?? "Utkast"} · {invoiceDisplayStatus(invoice, today)}
        {invoice.paid_amount_ore != null && invoice.status !== "void" ? (
          <span className="ml-2 font-normal text-muted-foreground">
            Betalt {formatCurrency(invoice.paid_amount_ore / 100, invoice.currency || "SEK")} av{" "}
            {formatCurrency(invoice.total_ore / 100, invoice.currency || "SEK")}
          </span>
        ) : null}
      </p>
      <div className="flex flex-wrap gap-2">
        {canPay ? (
          <Button type="button" className={cn(btn, "bg-gray-900 text-white dark:bg-zinc-50 dark:text-zinc-900")} onClick={openPay} disabled={busy}>
            Markera betald
          </Button>
        ) : null}
        {canUndo ? (
          <Button type="button" variant="outline" className={btn} onClick={() => void undoPay()} disabled={busy}>
            {invoice.status === "paid" ? "Ångra betald" : "Ångra delbetalning"}
          </Button>
        ) : null}
        {canSend ? (
          <>
            <Button type="button" variant="outline" className={btn} onClick={() => void openSend()} disabled={busy}>
              Skicka faktura
            </Button>
            <Button type="button" variant="outline" className={btn} onClick={openManual} disabled={busy}>
              Markera skickad
            </Button>
          </>
        ) : null}
      </div>

      <Dialog open={payOpen} onOpenChange={setPayOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Markera betald</DialogTitle>
            <DialogDescription>
              Total {formatCurrency(invoice.total_ore / 100, invoice.currency || "SEK")}. Ett lägre belopp bokförs som delbetalning.
            </DialogDescription>
          </DialogHeader>
          <label className="text-xs text-muted-foreground">
            Datum
            <input type="date" value={paidAt} max={today} onChange={(event) => setPaidAt(event.target.value)} className={fieldClass} />
          </label>
          <label className="text-xs text-muted-foreground">
            Belopp (SEK, inkl. moms)
            <input value={amount} inputMode="decimal" onChange={(event) => setAmount(event.target.value)} className={fieldClass} />
          </label>
          <label className="text-xs text-muted-foreground">
            Referens (valfri)
            <input value={reference} onChange={(event) => setReference(event.target.value)} className={fieldClass} />
          </label>
          <label className="text-xs text-muted-foreground">
            Anteckning (valfri)
            <textarea value={note} onChange={(event) => setNote(event.target.value)} className={cn(fieldClass, "min-h-20 py-2")} />
          </label>
          {payHint ? <p className="text-sm text-muted-foreground">{payHint}</p> : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setPayOpen(false)}>Avbryt</Button>
            <Button type="button" onClick={() => void submitPay()} disabled={busy}>Spara</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={sendOpen} onOpenChange={setSendOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Skicka faktura</DialogTitle>
            <DialogDescription>
              {preview
                ? `Från ${preview.from}. Svar går till ${preview.reply_to}. Bilaga: ${preview.filename}.`
                : "Förhandsgranskning"}
            </DialogDescription>
          </DialogHeader>
          <label className="text-xs text-muted-foreground">
            Till
            <input value={to} onChange={(event) => setTo(event.target.value)} className={fieldClass} />
          </label>
          <label className="text-xs text-muted-foreground">
            Kopia (valfri)
            <input value={cc} onChange={(event) => setCc(event.target.value)} className={fieldClass} />
          </label>
          <label className="text-xs text-muted-foreground">
            Meddelande
            <textarea value={message} onChange={(event) => setMessage(event.target.value)} className={cn(fieldClass, "min-h-40 py-2")} />
          </label>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setSendOpen(false)}>Avbryt</Button>
            <Button type="button" onClick={() => void submitSend()} disabled={busy || !to.trim()}>Skicka</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={manualOpen} onOpenChange={setManualOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Markera skickad</DialogTitle>
            <DialogDescription>
              Används när fakturan skickats utanför PACT. Inget mejl går iväg härifrån.
            </DialogDescription>
          </DialogHeader>
          <label className="text-xs text-muted-foreground">
            Datum
            <input type="date" value={sentAt} max={today} onChange={(event) => setSentAt(event.target.value)} className={fieldClass} />
          </label>
          <label className="text-xs text-muted-foreground">
            Mottagare
            <input value={sentTo} onChange={(event) => setSentTo(event.target.value)} className={fieldClass} placeholder="namn@foretag.se" />
          </label>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setManualOpen(false)}>Avbryt</Button>
            <Button type="button" onClick={() => void submitManual()} disabled={busy || !sentTo.trim()}>Spara</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
