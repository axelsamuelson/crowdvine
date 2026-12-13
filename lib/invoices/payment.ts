import type { SupabaseClient } from "@supabase/supabase-js";
import { getInvoice, type SavedInvoice } from "@/lib/invoices/drafts";
import { sekToOre } from "@/lib/invoices/money";
import { statusAfterPayment } from "@/lib/invoices/status";

function assertNoError(error: { message: string } | null): void {
  if (error) throw new Error(error.message);
}

async function reload(sb: SupabaseClient, invoiceId: string): Promise<SavedInvoice> {
  const saved = await getInvoice(sb, invoiceId);
  if (!saved) throw new Error("Kunde inte läsa fakturan efter betalningen");
  return saved;
}

export async function markInvoicePaid(
  sb: SupabaseClient,
  input: {
    invoiceId: string;
    paidAt: string;
    amountOre: number;
    reference?: string | null;
    note?: string | null;
  },
): Promise<SavedInvoice> {
  const current = await getInvoice(sb, input.invoiceId);
  if (!current) throw new Error("Fakturan hittades inte");
  statusAfterPayment(input.amountOre, current.total_ore);

  const { error } = await sb.rpc("mark_invoice_paid", {
    p_invoice_id: input.invoiceId,
    p_paid_at: input.paidAt,
    p_amount_ore: input.amountOre,
    p_reference: input.reference?.trim() || null,
    p_note: input.note?.trim() || null,
  });
  assertNoError(error);
  return reload(sb, input.invoiceId);
}

export async function markInvoicePaidFromSek(
  sb: SupabaseClient,
  input: {
    invoiceId: string;
    paidAt: string;
    amountSek?: number | null;
    reference?: string | null;
    note?: string | null;
  },
): Promise<SavedInvoice> {
  const current = await getInvoice(sb, input.invoiceId);
  if (!current) throw new Error("Fakturan hittades inte");
  const amountOre =
    input.amountSek == null ? current.total_ore : sekToOre(input.amountSek);
  return markInvoicePaid(sb, {
    invoiceId: input.invoiceId,
    paidAt: input.paidAt,
    amountOre,
    reference: input.reference,
    note: input.note,
  });
}

export async function unmarkInvoicePaid(
  sb: SupabaseClient,
  invoiceId: string,
): Promise<SavedInvoice> {
  const { error } = await sb.rpc("unmark_invoice_paid", { p_invoice_id: invoiceId });
  assertNoError(error);
  return reload(sb, invoiceId);
}
