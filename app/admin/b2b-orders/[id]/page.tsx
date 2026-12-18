import { notFound, redirect } from "next/navigation";
import { ManualInvoiceSummary } from "@/components/admin/manual-invoice-summary";
import { parseInvoiceDataFromRow } from "@/lib/dirty-wine-orders-server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

export const metadata = {
  title: "Manuell faktura",
};

export default async function ManualInvoicePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const sb = getSupabaseAdmin();
  const { data, error } = await sb
    .from("dirty_wine_orders")
    .select("id, order_id, status, invoice_id, invoice_data")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) notFound();

  const invoiceId = typeof data.invoice_id === "string" ? data.invoice_id : "";
  if (invoiceId) redirect(`/admin/invoices/${invoiceId}`);

  const invoice = parseInvoiceDataFromRow(data.invoice_data);
  if (!invoice) notFound();

  return (
    <ManualInvoiceSummary
      orderRowId={data.id}
      status={typeof data.status === "string" ? data.status : "Manuell faktura"}
      invoice={invoice}
    />
  );
}
