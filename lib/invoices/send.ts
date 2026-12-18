import type { SupabaseClient } from "@supabase/supabase-js";
import { getDirtywineReplyTo, getDirtywineResendFrom } from "@/lib/b2b/email-from";
import { sendEmail } from "@/lib/email";
import { getInvoice, type SavedInvoice } from "@/lib/invoices/drafts";
import {
  defaultInvoiceEmailText,
  defaultInvoiceRecipientEmails,
  invoiceEmailHtml,
  invoiceEmailSubject,
  normalizeEmailList,
} from "@/lib/invoices/email-copy";
import { invoicePdfFilename, renderInvoicePdf } from "@/lib/invoices/pdf";
import { loadInvoiceSenderDefaults } from "@/lib/invoices/sender";
import { stockholmToday } from "@/lib/invoices/status";

export type InvoiceEmailPreview = {
  from: string;
  reply_to: string;
  to: string[];
  cc: string[];
  subject: string;
  message: string;
  filename: string;
};

const MAX_RECIPIENTS = 10;

function assertNoError(error: { message: string } | null): void {
  if (error) throw new Error(error.message);
}

function requireSendable(invoice: SavedInvoice): void {
  if (invoice.status !== "issued" && invoice.status !== "paid") {
    throw new Error(
      invoice.invoice_number
        ? `Faktura ${invoice.invoice_number} måste vara utfärdad innan den kan skickas`
        : "Fakturan måste vara utfärdad innan den kan skickas",
    );
  }
  if (!invoice.invoice_number?.trim()) {
    throw new Error("Fakturan saknar fakturanummer");
  }
}

function limitRecipients(emails: string[], label: string): string[] {
  if (emails.length > MAX_RECIPIENTS) {
    throw new Error(`${label} kan ha högst ${MAX_RECIPIENTS} adresser`);
  }
  return emails;
}

export async function previewInvoiceSend(
  sb: SupabaseClient,
  invoiceId: string,
): Promise<InvoiceEmailPreview> {
  const invoice = await getInvoice(sb, invoiceId);
  if (!invoice) throw new Error("Fakturan hittades inte");
  requireSendable(invoice);
  const number = invoice.invoice_number as string;
  return {
    from: getDirtywineResendFrom(),
    reply_to: getDirtywineReplyTo(),
    to: defaultInvoiceRecipientEmails(invoice),
    cc: [],
    subject: invoiceEmailSubject(number, invoice.language),
    message: defaultInvoiceEmailText(invoice),
    filename: invoicePdfFilename(invoice),
  };
}

async function insertSend(
  sb: SupabaseClient,
  row: {
    invoice_id: string;
    sent_at: string;
    sent_to: string[];
    method: "email_pact" | "manual";
    message_id: string | null;
    status: "sent" | "failed" | "bounced";
    error: string | null;
  },
): Promise<void> {
  const { error } = await sb.from("invoice_sends").insert(row);
  assertNoError(error);
}

export async function sendInvoice(
  sb: SupabaseClient,
  input: {
    invoiceId: string;
    to?: string | string[] | null;
    cc?: string | string[] | null;
    message?: string | null;
  },
): Promise<SavedInvoice> {
  const invoice = await getInvoice(sb, input.invoiceId);
  if (!invoice) throw new Error("Fakturan hittades inte");
  requireSendable(invoice);

  const to = limitRecipients(
    input.to == null || (Array.isArray(input.to) && input.to.length === 0) || input.to === ""
      ? defaultInvoiceRecipientEmails(invoice)
      : normalizeEmailList(input.to),
    "Mottagare",
  );
  if (to.length === 0) {
    throw new Error("Fakturan saknar en primär kontakt med e-post");
  }
  const cc = limitRecipients(
    input.cc == null || input.cc === "" ? [] : normalizeEmailList(input.cc),
    "Kopia",
  );
  const overlap = cc.filter((email) => to.includes(email));
  if (overlap.length > 0) {
    throw new Error("Kopia kan inte vara samma adress som mottagaren");
  }

  const number = invoice.invoice_number as string;
  const message = input.message?.trim() || defaultInvoiceEmailText(invoice);
  const sender = invoice.sender_snapshot ? null : await loadInvoiceSenderDefaults(sb);
  const pdf = renderInvoicePdf(invoice, sender);
  const filename = invoicePdfFilename(invoice);
  const sentTo = [...to, ...cc];
  let messageId: string | null = null;
  try {
    const data = await sendEmail({
      from: getDirtywineResendFrom(),
      replyTo: getDirtywineReplyTo(),
      to,
      cc: cc.length > 0 ? cc : undefined,
      subject: invoiceEmailSubject(number, invoice.language),
      text: message,
      html: invoiceEmailHtml(message),
      attachments: [
        {
          filename,
          content: Buffer.from(pdf).toString("base64"),
        },
      ],
    });
    messageId = data?.id ?? null;
  } catch (error) {
    const messageText = error instanceof Error ? error.message : "Kunde inte skicka mejlet";
    try {
      await insertSend(sb, {
        invoice_id: invoice.id,
        sent_at: new Date().toISOString(),
        sent_to: sentTo,
        method: "email_pact",
        message_id: null,
        status: "failed",
        error: messageText.slice(0, 500),
      });
    } catch (insertError) {
      console.error("invoice_sends failed row:", insertError);
    }
    throw error instanceof Error ? error : new Error(messageText);
  }

  await insertSend(sb, {
    invoice_id: invoice.id,
    sent_at: new Date().toISOString(),
    sent_to: sentTo,
    method: "email_pact",
    message_id: messageId,
    status: "sent",
    error: null,
  });

  const saved = await getInvoice(sb, invoice.id);
  if (!saved) throw new Error("Kunde inte läsa fakturan efter utskick");
  return saved;
}

export async function markInvoiceSent(
  sb: SupabaseClient,
  input: {
    invoiceId: string;
    sentAt?: string | null;
    sentTo: string | string[];
  },
): Promise<SavedInvoice> {
  const invoice = await getInvoice(sb, input.invoiceId);
  if (!invoice) throw new Error("Fakturan hittades inte");
  requireSendable(invoice);
  const sentTo = limitRecipients(normalizeEmailList(input.sentTo), "Mottagare");
  if (sentTo.length === 0) throw new Error("Ange minst en mottagare");
  const sentAtDate = input.sentAt?.trim() || stockholmToday();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(sentAtDate)) {
    throw new Error("Datum ska vara YYYY-MM-DD");
  }
  if (sentAtDate > stockholmToday()) {
    throw new Error("Skickdatum kan inte ligga i framtiden");
  }
  await insertSend(sb, {
    invoice_id: invoice.id,
    sent_at: `${sentAtDate}T12:00:00.000Z`,
    sent_to: sentTo,
    method: "manual",
    message_id: null,
    status: "sent",
    error: null,
  });
  const saved = await getInvoice(sb, invoice.id);
  if (!saved) throw new Error("Kunde inte läsa fakturan efter markering");
  return saved;
}

export async function applyInvoiceSendProviderEvent(
  sb: SupabaseClient,
  event: { type: string; emailId: string; error?: string | null },
): Promise<{ updated: boolean }> {
  const { invoiceSendStatusFromResendEvent } = await import("@/lib/email/resend-webhook");
  const status = invoiceSendStatusFromResendEvent(event.type);
  if (!status || !event.emailId) return { updated: false };
  const { data, error } = await sb
    .from("invoice_sends")
    .update({
      status,
      error: event.error?.slice(0, 500) ?? null,
    })
    .eq("message_id", event.emailId)
    .eq("method", "email_pact")
    .select("id");
  assertNoError(error);
  return { updated: Array.isArray(data) && data.length > 0 };
}
