import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { invoiceSendStatusFromResendEvent, verifyResendWebhook } from "@/lib/email/resend-webhook";
import { applyInvoiceSendProviderEvent } from "@/lib/invoices/send";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

const payloadSchema = z
  .object({
    type: z.string(),
    data: z
      .object({
        email_id: z.string().optional(),
        bounce: z
          .object({
            message: z.string().optional(),
          })
          .optional(),
      })
      .passthrough(),
  })
  .passthrough();

/**
 * Resend delivery webhooks (Svix). Bounce and failure update invoice_sends.
 * Delivered stays status sent. Unrelated message ids are acknowledged.
 */
export async function POST(request: NextRequest) {
  const secret = process.env.RESEND_WEBHOOK_SECRET?.trim();
  if (!secret) {
    console.error("[resend-webhook] RESEND_WEBHOOK_SECRET is not set");
    return NextResponse.json({ error: "Webhook secret is not configured" }, { status: 500 });
  }

  const payload = await request.text();
  const verified = verifyResendWebhook({
    payload,
    secret,
    headers: {
      id: request.headers.get("svix-id"),
      timestamp: request.headers.get("svix-timestamp"),
      signature: request.headers.get("svix-signature"),
    },
  });
  if (!verified) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let json: unknown;
  try {
    json = JSON.parse(payload);
  } catch {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }
  const parsed = payloadSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  const status = invoiceSendStatusFromResendEvent(parsed.data.type);
  const emailId = parsed.data.data.email_id ?? "";
  if (!status || !emailId) {
    return NextResponse.json({ ok: true, updated: false });
  }

  try {
    const result = await applyInvoiceSendProviderEvent(getSupabaseAdmin(), {
      type: parsed.data.type,
      emailId,
      error: parsed.data.data.bounce?.message ?? null,
    });
    return NextResponse.json({ ok: true, updated: result.updated });
  } catch (error) {
    console.error("[resend-webhook]", error instanceof Error ? error.message : "update failed");
    return NextResponse.json({ error: "Failed to update send" }, { status: 500 });
  }
}
