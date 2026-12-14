"use server";

import { revalidatePath } from "next/cache";
import { getCurrentAdmin } from "@/lib/admin-auth-server";
import {
  createInvoiceDraft,
  deleteInvoiceDraft,
  getInvoice,
  issueInvoice,
  listInvoices,
  voidInvoice,
  updateInvoiceDraft,
  updateInvoiceLanguage,
  type SavedInvoice,
} from "@/lib/invoices/drafts";
import { markInvoicePaidFromSek, unmarkInvoicePaid } from "@/lib/invoices/payment";
import {
  markInvoiceSent,
  previewInvoiceSend,
  sendInvoice,
  type InvoiceEmailPreview,
} from "@/lib/invoices/send";
import { invoiceEmailAttachment, renderInvoicePdf } from "@/lib/invoices/pdf";
import { loadInvoiceSenderDefaults } from "@/lib/invoices/sender";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

export type InvoiceActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

function fail(error: unknown): { ok: false; error: string } {
  return { ok: false, error: error instanceof Error ? error.message : "Okänt fel" };
}

function revalidateInvoiceViews(invoiceId?: string) {
  revalidatePath("/admin/bookings/dirty-wine");
  revalidatePath("/admin/b2b-orders");
  if (invoiceId) revalidatePath(`/admin/invoices/${invoiceId}`);
}

async function adminGate(): Promise<
  | { ok: true; sb: ReturnType<typeof getSupabaseAdmin>; adminId: string }
  | { ok: false; error: string }
> {
  const admin = await getCurrentAdmin();
  if (!admin) return { ok: false, error: "Admin access required" };
  return { ok: true, sb: getSupabaseAdmin(), adminId: admin.id };
}

export async function listSavedInvoicesAction(): Promise<InvoiceActionResult<SavedInvoice[]>> {
  const gate = await adminGate();
  if (!gate.ok) return gate;
  try {
    return { ok: true, data: await listInvoices(gate.sb, {}) };
  } catch (error) {
    return fail(error);
  }
}

export async function getSavedInvoiceAction(
  invoiceId: string,
): Promise<InvoiceActionResult<SavedInvoice>> {
  const gate = await adminGate();
  if (!gate.ok) return gate;
  try {
    const data = await getInvoice(gate.sb, invoiceId);
    if (!data) return { ok: false, error: "Fakturan hittades inte" };
    return { ok: true, data };
  } catch (error) {
    return fail(error);
  }
}

export async function saveInvoiceDraftAction(
  input: unknown,
): Promise<InvoiceActionResult<SavedInvoice>> {
  const gate = await adminGate();
  if (!gate.ok) return gate;
  try {
    const data = await createInvoiceDraft(gate.sb, input, {
      createdVia: "admin",
      createdBy: gate.adminId,
    });
    revalidateInvoiceViews(data.id);
    return { ok: true, data };
  } catch (error) {
    return fail(error);
  }
}

export async function updateInvoiceDraftAction(
  input: unknown,
): Promise<InvoiceActionResult<SavedInvoice>> {
  const gate = await adminGate();
  if (!gate.ok) return gate;
  try {
    const data = await updateInvoiceDraft(gate.sb, input);
    revalidateInvoiceViews(data.id);
    return { ok: true, data };
  } catch (error) {
    return fail(error);
  }
}

export async function updateInvoiceLanguageAction(
  input: unknown,
): Promise<InvoiceActionResult<SavedInvoice>> {
  const gate = await adminGate();
  if (!gate.ok) return gate;
  try {
    const data = await updateInvoiceLanguage(gate.sb, input);
    revalidateInvoiceViews(data.id);
    return { ok: true, data };
  } catch (error) {
    return fail(error);
  }
}

export async function issueInvoiceAction(
  invoiceId: string,
): Promise<InvoiceActionResult<SavedInvoice>> {
  const gate = await adminGate();
  if (!gate.ok) return gate;
  try {
    const data = await issueInvoice(gate.sb, invoiceId);
    revalidateInvoiceViews(data.id);
    return { ok: true, data };
  } catch (error) {
    return fail(error);
  }
}

export async function voidInvoiceAction(
  invoiceId: string,
): Promise<InvoiceActionResult<SavedInvoice>> {
  const gate = await adminGate();
  if (!gate.ok) return gate;
  try {
    const data = await voidInvoice(gate.sb, invoiceId);
    revalidateInvoiceViews(data.id);
    return { ok: true, data };
  } catch (error) {
    return fail(error);
  }
}

export async function markInvoicePaidAction(input: {
  invoiceId: string;
  paidAt: string;
  amountSek: number;
  reference?: string;
  note?: string;
}): Promise<InvoiceActionResult<SavedInvoice>> {
  const gate = await adminGate();
  if (!gate.ok) return gate;
  try {
    const data = await markInvoicePaidFromSek(gate.sb, {
      invoiceId: input.invoiceId,
      paidAt: input.paidAt,
      amountSek: input.amountSek,
      reference: input.reference,
      note: input.note,
    });
    revalidateInvoiceViews(data.id);
    return { ok: true, data };
  } catch (error) {
    return fail(error);
  }
}

export async function unmarkInvoicePaidAction(
  invoiceId: string,
): Promise<InvoiceActionResult<SavedInvoice>> {
  const gate = await adminGate();
  if (!gate.ok) return gate;
  try {
    const data = await unmarkInvoicePaid(gate.sb, invoiceId);
    revalidateInvoiceViews(data.id);
    return { ok: true, data };
  } catch (error) {
    return fail(error);
  }
}

export async function previewInvoiceSendAction(
  invoiceId: string,
): Promise<InvoiceActionResult<InvoiceEmailPreview>> {
  const gate = await adminGate();
  if (!gate.ok) return gate;
  try {
    return { ok: true, data: await previewInvoiceSend(gate.sb, invoiceId) };
  } catch (error) {
    return fail(error);
  }
}

export async function sendInvoiceAction(input: {
  invoiceId: string;
  to: string;
  cc?: string;
  message?: string;
}): Promise<InvoiceActionResult<SavedInvoice>> {
  const gate = await adminGate();
  if (!gate.ok) return gate;
  try {
    const data = await sendInvoice(gate.sb, {
      invoiceId: input.invoiceId,
      to: input.to,
      cc: input.cc,
      message: input.message,
    });
    revalidateInvoiceViews(data.id);
    return { ok: true, data };
  } catch (error) {
    return fail(error);
  }
}

export async function markInvoiceSentAction(input: {
  invoiceId: string;
  sentAt: string;
  sentTo: string;
}): Promise<InvoiceActionResult<SavedInvoice>> {
  const gate = await adminGate();
  if (!gate.ok) return gate;
  try {
    const data = await markInvoiceSent(gate.sb, {
      invoiceId: input.invoiceId,
      sentAt: input.sentAt,
      sentTo: input.sentTo,
    });
    revalidateInvoiceViews(data.id);
    return { ok: true, data };
  } catch (error) {
    return fail(error);
  }
}

export async function downloadInvoicePdfAction(
  invoiceId: string,
): Promise<InvoiceActionResult<{ filename: string; pdf_base64: string }>> {
  const gate = await adminGate();
  if (!gate.ok) return gate;
  try {
    const invoice = await getInvoice(gate.sb, invoiceId);
    if (!invoice) return { ok: false, error: "Fakturan hittades inte" };
    const sender = invoice.sender_snapshot ? null : await loadInvoiceSenderDefaults(gate.sb);
    const pdf = renderInvoicePdf(invoice, sender);
    const attachment = invoiceEmailAttachment(invoice, pdf, sender);
    return { ok: true, data: { filename: attachment.filename, pdf_base64: attachment.pdf_base64 } };
  } catch (error) {
    return fail(error);
  }
}

export async function deleteInvoiceDraftAction(
  invoiceId: string,
): Promise<InvoiceActionResult<{ id: string }>> {
  const gate = await adminGate();
  if (!gate.ok) return gate;
  try {
    await deleteInvoiceDraft(gate.sb, invoiceId);
    revalidateInvoiceViews(invoiceId);
    return { ok: true, data: { id: invoiceId } };
  } catch (error) {
    return fail(error);
  }
}
