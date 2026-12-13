import { createHmac, timingSafeEqual } from "crypto";

export type ResendWebhookHeaders = {
  id: string | null;
  timestamp: string | null;
  signature: string | null;
};

const DEFAULT_TOLERANCE_SEC = 300;

function signingKey(secret: string): Buffer {
  const raw = secret.startsWith("whsec_") ? secret.slice("whsec_".length) : secret;
  return Buffer.from(raw, "base64");
}

/**
 * Svix signature used by Resend webhooks.
 * Header `svix-signature` is a space-separated list of `v1,<base64>`.
 */
export function verifyResendWebhook(opts: {
  payload: string;
  headers: ResendWebhookHeaders;
  secret: string;
  nowMs?: number;
  toleranceSec?: number;
}): boolean {
  const { id, timestamp, signature } = opts.headers;
  if (!id || !timestamp || !signature || !opts.secret) return false;
  const ts = Number(timestamp);
  if (!Number.isFinite(ts)) return false;
  const now = Math.floor((opts.nowMs ?? Date.now()) / 1000);
  if (Math.abs(now - ts) > (opts.toleranceSec ?? DEFAULT_TOLERANCE_SEC)) return false;

  const expected = createHmac("sha256", signingKey(opts.secret))
    .update(`${id}.${timestamp}.${opts.payload}`)
    .digest("base64");
  const expectedBuf = Buffer.from(expected);
  const candidates = signature
    .split(" ")
    .map((part) => {
      const [version, value] = part.split(",");
      return version === "v1" && value ? value : null;
    })
    .filter((value): value is string => Boolean(value));

  return candidates.some((value) => {
    const got = Buffer.from(value);
    if (got.length !== expectedBuf.length) return false;
    return timingSafeEqual(got, expectedBuf);
  });
}

/** Resend events that change invoice_sends.status. Delivery stays `sent`. */
export function invoiceSendStatusFromResendEvent(
  type: string,
): "bounced" | "failed" | null {
  if (type === "email.bounced") return "bounced";
  if (type === "email.failed") return "failed";
  return null;
}
