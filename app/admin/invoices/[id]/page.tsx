import { notFound } from "next/navigation";
import { InvoiceOverview } from "@/components/admin/invoice-overview";
import { getInvoiceOverview } from "@/lib/invoices/overview";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

export const metadata = {
  title: "Faktura",
};

export default async function AdminInvoicePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const overview = await getInvoiceOverview(getSupabaseAdmin(), id);
  if (!overview) notFound();
  return <InvoiceOverview data={overview} />;
}
