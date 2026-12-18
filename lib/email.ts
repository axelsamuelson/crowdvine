import { Resend } from "resend";

/** Verified sender in Resend (full RFC form). Override in Vercel / .env.local. */
export function defaultResendFrom(): string {
  return process.env.RESEND_FROM?.trim() || "PACT <noreply@pactwines.com>";
}

/** Customer-facing Reply-To (monitored inbox). Override with RESEND_REPLY_TO. */
export function defaultCustomerReplyTo(): string {
  return process.env.RESEND_REPLY_TO?.trim() || "customer@pactwines.com";
}

/**
 * Low-level transactional send (Resend). Throws on failure so callers can map errors.
 * Set `RESEND_API_KEY` in the environment (Vercel or .env.local).
 * From stays noreply (or RESEND_FROM); Reply-To defaults to customer@ for customer replies.
 * `attachments` are base64 file bodies. Resend accepts them on emails.send.
 */
export async function sendEmail({
  to,
  cc,
  subject,
  html,
  text,
  from = defaultResendFrom(),
  replyTo = defaultCustomerReplyTo(),
  attachments,
}: {
  to: string | string[];
  cc?: string | string[];
  subject: string;
  html: string;
  text?: string;
  from?: string;
  replyTo?: string;
  attachments?: { filename: string; content: string }[];
}) {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("RESEND_API_KEY is not set");
  }

  const resend = new Resend(apiKey);
  const { data, error } = await resend.emails.send({
    from,
    to,
    subject,
    html,
    replyTo,
    ...(cc ? { cc } : {}),
    ...(text ? { text } : {}),
    ...(attachments?.length
      ? {
          attachments: attachments.map((file) => ({
            filename: file.filename,
            content: file.content,
          })),
        }
      : {}),
  });

  if (error) {
    console.error("[Resend] Failed to send email:", error);
    throw new Error(error.message);
  }
  return data;
}
