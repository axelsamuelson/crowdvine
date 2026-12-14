"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Maximize2, Minimize2 } from "lucide-react";
import { InvoiceDocumentPreview } from "@/components/admin/invoice-document-preview";
import {
  deleteInvoiceDraftAction,
  issueInvoiceAction,
  markInvoicePaidAction,
  markInvoiceSentAction,
  previewInvoiceSendAction,
  sendInvoiceAction,
  unmarkInvoicePaidAction,
  updateInvoiceLanguageAction,
  voidInvoiceAction,
} from "@/lib/actions/invoices";
import type { SavedInvoice } from "@/lib/invoices/drafts";
import type { InvoiceLanguage } from "@/lib/invoices/document-copy";
import type { InvoiceEmailPreview } from "@/lib/invoices/send";
import { sekToOre } from "@/lib/invoices/money";
import { isPartialPayment, statusAfterPayment, stockholmToday } from "@/lib/invoices/status";
import { formatCurrency } from "@/lib/invoice-utils";
import { appendCanvasToPdfAsA4Pages } from "@/lib/pdf-html2canvas-a4-multipage";
import {
  getHtml2CanvasPdfScale,
  html2canvasPdfBaseOptions,
} from "@/lib/pdf-html2canvas-capture";
import { ADMIN_OUTLINE_BUTTON_CLASS, ADMIN_PAGE_PRIMARY_BUTTON_CLASS } from "@/lib/admin-form-styles";
import { cn } from "@/lib/utils";

const fieldClass =
  "mt-1 min-h-[44px] w-full rounded-md border border-input bg-background px-3 text-sm text-foreground";

const btn = "min-h-[44px] h-auto shrink-0 rounded-lg px-3.5 text-xs font-medium";

function parseSek(value: string): number {
  const normalized = value.trim().replace(/\s/g, "").replace(",", ".");
  const amount = Number(normalized);
  if (!Number.isFinite(amount) || amount < 0) throw new Error("Ogiltigt belopp");
  return amount;
}

export function InvoiceOverviewActions({
  invoice,
  onUpdated,
}: {
  invoice: SavedInvoice;
  onUpdated: (invoice: SavedInvoice) => void;
}) {
  const router = useRouter();
  const today = stockholmToday();
  const partial = isPartialPayment(invoice);
  const invoiceRef = useRef<HTMLDivElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<"issue" | "void" | "delete" | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewFullscreen, setPreviewFullscreen] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  const [sendOpen, setSendOpen] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [paidAt, setPaidAt] = useState(today);
  const [amount, setAmount] = useState((invoice.total_ore / 100).toFixed(2));
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [preview, setPreview] = useState<InvoiceEmailPreview | null>(null);
  const [to, setTo] = useState("");
  const [cc, setCc] = useState("");
  const [message, setMessage] = useState("");
  const [sentAt, setSentAt] = useState(today);
  const [sentTo, setSentTo] = useState("");

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    try {
      await work();
    } finally {
      setBusy(false);
    }
  };

  const setLanguage = (language: InvoiceLanguage) =>
    run(async () => {
      if (invoice.language === language) return;
      const result = await updateInvoiceLanguageAction({
        invoice_id: invoice.id,
        language,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      onUpdated(result.data);
      toast.success(language === "en" ? "Invoice language set to English." : "Fakturans språk är svenska.");
    });

  const downloadPdf = () =>
    run(async () => {
      const wasOpen = previewOpen;
      if (!wasOpen) {
        setPreviewOpen(true);
        await new Promise<void>((resolve) => {
          requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
        });
        // Give sender defaults / logo a beat to land.
        await new Promise((resolve) => setTimeout(resolve, 400));
      }
      const el = invoiceRef.current;
      if (!el) {
        toast.error("Kunde inte skapa PDF. Öppna förhandsgranskningen och försök igen.");
        return;
      }
      try {
        const canvas = await html2canvas(el, {
          ...html2canvasPdfBaseOptions,
          scale: getHtml2CanvasPdfScale(el),
        });
        const pdf = new jsPDF({
          orientation: "portrait",
          unit: "mm",
          format: "a4",
          compress: true,
        });
        appendCanvasToPdfAsA4Pages(pdf, canvas);
        const safeNumber = (invoice.invoice_number || "faktura").replace(/[^\w.-]+/g, "_");
        pdf.save(`invoice-${safeNumber}.pdf`);
      } catch (error) {
        console.error("PDF export failed:", error);
        toast.error("Kunde inte skapa PDF");
      } finally {
        if (!wasOpen) setPreviewOpen(false);
      }
    });

  const issue = () =>
    run(async () => {
      const result = await issueInvoiceAction(invoice.id);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setConfirm(null);
      onUpdated(result.data);
      toast.success("Fakturan är utfärdad.");
    });

  const voidInvoice = () =>
    run(async () => {
      const result = await voidInvoiceAction(invoice.id);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setConfirm(null);
      onUpdated(result.data);
      toast.success("Fakturan är makulerad.");
    });

  const removeDraft = () =>
    run(async () => {
      const result = await deleteInvoiceDraftAction(invoice.id);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setConfirm(null);
      toast.success("Utkastet är borttaget.");
      router.push("/admin/b2b-orders?tab=invoices");
      router.refresh();
    });

  const openSend = () =>
    run(async () => {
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
    });

  const submitSend = () =>
    run(async () => {
      const result = await sendInvoiceAction({ invoiceId: invoice.id, to, cc, message });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setSendOpen(false);
      onUpdated(result.data);
      toast.success("Fakturan är skickad.");
    });

  const submitManual = () =>
    run(async () => {
      const result = await markInvoiceSentAction({ invoiceId: invoice.id, sentAt, sentTo });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setManualOpen(false);
      onUpdated(result.data);
      toast.success("Fakturan är markerad som skickad.");
    });

  const submitPay = () =>
    run(async () => {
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
      toast.success(result.data.status === "paid" ? "Fakturan är markerad som betald." : "Delbetalningen är bokförd.");
    });

  const undoPay = () =>
    run(async () => {
      const result = await unmarkInvoicePaidAction(invoice.id);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      onUpdated(result.data);
      toast.success("Betalningen är ångrad.");
    });

  let payHint = "";
  try {
    const next = statusAfterPayment(sekToOre(parseSek(amount)), invoice.total_ore);
    payHint = next === "paid" ? "Beloppet täcker fakturan. Status blir betald." : "Delvis betald. Status förblir utfärdad.";
  } catch {
    payHint = "";
  }

  const confirmCopy = {
    issue: {
      title: "Utfärda fakturan?",
      body: "Den får nästa löpnummer, lagret räknas ner och utkastet kan inte ändras efteråt.",
      action: "Utfärda",
      run: issue,
    },
    void: {
      title: "Makulera fakturan?",
      body: "Allokerat lager återförs. Fakturan blir låst.",
      action: "Makulera",
      run: voidInvoice,
    },
    delete: {
      title: "Ta bort utkastet?",
      body: "Utkastet och dess rader tas bort. Det går inte att ångra.",
      action: "Ta bort",
      run: removeDraft,
    },
  } as const;

  return (
    <>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          className={cn(btn, ADMIN_OUTLINE_BUTTON_CLASS)}
          onClick={() => setPreviewOpen(true)}
          disabled={busy}
        >
          Förhandsgranska
        </Button>
        {invoice.status === "draft" ? (
          <>
            <Button type="button" className={cn(btn, ADMIN_PAGE_PRIMARY_BUTTON_CLASS)} onClick={() => router.push(`/admin/b2b-orders?edit=${invoice.id}`)}>
              Redigera
            </Button>
            <Button type="button" className={cn(btn, ADMIN_PAGE_PRIMARY_BUTTON_CLASS)} onClick={() => setConfirm("issue")} disabled={busy}>
              Utfärda
            </Button>
            <Button type="button" variant="outline" className={cn(btn, ADMIN_OUTLINE_BUTTON_CLASS)} onClick={() => setConfirm("delete")} disabled={busy}>
              Ta bort
            </Button>
          </>
        ) : null}
        {invoice.status === "issued" ? (
          <>
            <Button type="button" variant="outline" className={cn(btn, ADMIN_OUTLINE_BUTTON_CLASS)} onClick={() => void downloadPdf()} disabled={busy}>
              Ladda ner PDF
            </Button>
            <Button type="button" className={cn(btn, ADMIN_PAGE_PRIMARY_BUTTON_CLASS)} onClick={() => void openSend()} disabled={busy}>
              Skicka
            </Button>
            <Button
              type="button"
              variant="outline"
              className={cn(btn, ADMIN_OUTLINE_BUTTON_CLASS)}
              onClick={() => {
                setSentAt(today);
                setSentTo(invoice.recipient?.primary_contact?.email ?? invoice.recipient?.email ?? "");
                setManualOpen(true);
              }}
              disabled={busy}
            >
              Markera skickad
            </Button>
            <Button
              type="button"
              variant="outline"
              className={cn(btn, ADMIN_OUTLINE_BUTTON_CLASS)}
              onClick={() => {
                setPaidAt(today);
                setAmount((invoice.total_ore / 100).toFixed(2));
                setReference(invoice.payment_reference ?? "");
                setNote("");
                setPayOpen(true);
              }}
              disabled={busy}
            >
              Markera betald
            </Button>
            {partial ? (
              <Button type="button" variant="outline" className={cn(btn, ADMIN_OUTLINE_BUTTON_CLASS)} onClick={() => void undoPay()} disabled={busy}>
                Ångra delbetalning
              </Button>
            ) : null}
            <Button type="button" variant="outline" className={cn(btn, ADMIN_OUTLINE_BUTTON_CLASS)} onClick={() => setConfirm("void")} disabled={busy}>
              Makulera
            </Button>
          </>
        ) : null}
        {invoice.status === "paid" ? (
          <>
            <Button type="button" variant="outline" className={cn(btn, ADMIN_OUTLINE_BUTTON_CLASS)} onClick={() => void downloadPdf()} disabled={busy}>
              Ladda ner PDF
            </Button>
            <Button type="button" variant="outline" className={cn(btn, ADMIN_OUTLINE_BUTTON_CLASS)} onClick={() => void undoPay()} disabled={busy}>
              Ångra betald
            </Button>
          </>
        ) : null}
        {invoice.status === "void" ? (
          <Button type="button" variant="outline" className={cn(btn, ADMIN_OUTLINE_BUTTON_CLASS)} onClick={() => void downloadPdf()} disabled={busy}>
            Ladda ner PDF
          </Button>
        ) : null}
      </div>

      <Dialog
        open={previewOpen}
        onOpenChange={(open) => {
          setPreviewOpen(open);
          if (!open) setPreviewFullscreen(false);
        }}
      >
        <DialogContent
          hideCloseButton={previewFullscreen}
          className={cn(
            "flex flex-col gap-0 overflow-hidden p-0",
            previewFullscreen
              ? "left-0 top-0 h-dvh w-screen max-w-none translate-x-0 translate-y-0 rounded-none border-0"
              : "h-[min(92vh,920px)] w-[min(960px,96vw)] max-w-none",
          )}
        >
          <div className="flex shrink-0 flex-wrap items-start justify-between gap-3 border-b border-border px-4 py-3 sm:px-6">
            <DialogHeader className="space-y-1 text-left">
              <DialogTitle>Förhandsgranska faktura</DialogTitle>
              <DialogDescription>
                Samma layout som under Skapa faktura. Välj språk för PDF och mejl.
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-2 text-xs text-muted-foreground">
                Språk
                <select
                  value={invoice.language}
                  disabled={busy || invoice.status === "void"}
                  onChange={(event) =>
                    void setLanguage(event.target.value === "en" ? "en" : "sv")
                  }
                  className="min-h-[36px] rounded-md border border-input bg-background px-2 text-sm text-foreground"
                >
                  <option value="sv">Svenska</option>
                  <option value="en">English</option>
                </select>
              </label>
              <Button
                type="button"
                variant="outline"
                className={cn(btn, ADMIN_OUTLINE_BUTTON_CLASS)}
                onClick={() => setPreviewFullscreen((value) => !value)}
              >
                {previewFullscreen ? (
                  <>
                    <Minimize2 className="mr-1.5 h-3.5 w-3.5" aria-hidden />
                    Stäng helskärm
                  </>
                ) : (
                  <>
                    <Maximize2 className="mr-1.5 h-3.5 w-3.5" aria-hidden />
                    Helskärm
                  </>
                )}
              </Button>
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-muted/30 px-3 py-4 sm:px-6">
            <div className="mx-auto max-w-[210mm]">
              <InvoiceDocumentPreview invoice={invoice} invoiceRef={invoiceRef} />
            </div>
          </div>
          <DialogFooter className="shrink-0 border-t border-border px-4 py-3 sm:px-6">
            <Button type="button" variant="outline" onClick={() => setPreviewOpen(false)}>
              Stäng
            </Button>
            <Button
              type="button"
              className={ADMIN_PAGE_PRIMARY_BUTTON_CLASS}
              onClick={() => void downloadPdf()}
              disabled={busy}
            >
              Ladda ner PDF
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirm !== null} onOpenChange={(open) => !open && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm ? confirmCopy[confirm].title : ""}</AlertDialogTitle>
            <AlertDialogDescription>{confirm ? confirmCopy[confirm].body : ""}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Avbryt</AlertDialogCancel>
            <Button type="button" className={ADMIN_PAGE_PRIMARY_BUTTON_CLASS} disabled={busy || !confirm} onClick={() => confirm && void confirmCopy[confirm].run()}>
              {confirm ? confirmCopy[confirm].action : ""}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={sendOpen} onOpenChange={setSendOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Skicka faktura?</DialogTitle>
            <DialogDescription>
              {preview
                ? `Från ${preview.from}. Svar går till ${preview.reply_to}. Bilaga: ${preview.filename}. Inget skickas förrän du bekräftar.`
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
            <Button type="button" className={ADMIN_PAGE_PRIMARY_BUTTON_CLASS} onClick={() => void submitSend()} disabled={busy || !to.trim()}>
              Skicka
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={manualOpen} onOpenChange={setManualOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Markera skickad</DialogTitle>
            <DialogDescription>Används när fakturan skickats utanför PACT. Inget mejl går iväg härifrån.</DialogDescription>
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
            <Button type="button" className={ADMIN_PAGE_PRIMARY_BUTTON_CLASS} onClick={() => void submitManual()} disabled={busy || !sentTo.trim()}>
              Spara
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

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
            <Button type="button" className={ADMIN_PAGE_PRIMARY_BUTTON_CLASS} onClick={() => void submitPay()} disabled={busy}>
              Spara
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
