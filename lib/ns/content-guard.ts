/**
 * PACT NS must never hold customer personal data or secrets (AGENTS.md).
 * This is a coarse guard against the obvious cases, not a full PII scanner:
 * it rejects e-mail addresses outside PACT's own domains and strings that look
 * like keys or tokens. Orders are referenced by id prefix, never by customer.
 */

const OWN_EMAIL_DOMAINS = ["pactwines.com", "dirtywine.se"];

const EMAIL_RE = /[A-Z0-9._%+-]+@([A-Z0-9.-]+\.[A-Z]{2,})/gi;

const SECRET_PATTERNS: Array<{ re: RegExp; label: string }> = [
  { re: /\bsk_(live|test)_[A-Za-z0-9]{10,}/, label: "Stripe-nyckel" },
  { re: /\brk_(live|test)_[A-Za-z0-9]{10,}/, label: "Stripe-nyckel" },
  { re: /\bwhsec_[A-Za-z0-9]{10,}/, label: "webhook-hemlighet" },
  { re: /\bpns_[A-Za-z0-9_-]{20,}/, label: "PACT NS-nyckel" },
  { re: /\bre_[A-Za-z0-9]{20,}/, label: "Resend-nyckel" },
  { re: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/, label: "token (JWT)" },
  { re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/, label: "privat nyckel" },
  { re: /\bservice_role\b\s*[:=]\s*\S{20,}/i, label: "service role-nyckel" },
];

export type ContentGuardResult = { ok: true } | { ok: false; message: string };

export function checkNsContent(
  fields: Record<string, string | null | undefined>,
): ContentGuardResult {
  for (const [field, value] of Object.entries(fields)) {
    if (!value) continue;

    for (const { re, label } of SECRET_PATTERNS) {
      if (re.test(value)) {
        return {
          ok: false,
          message: `Fältet ${field} ser ut att innehålla en hemlighet (${label}). Hemligheter hör inte hemma i PACT NS.`,
        };
      }
    }

    for (const match of value.matchAll(EMAIL_RE)) {
      const domain = match[1]!.toLowerCase();
      const own = OWN_EMAIL_DOMAINS.some(
        (d) => domain === d || domain.endsWith(`.${d}`),
      );
      if (!own) {
        return {
          ok: false,
          message: `Fältet ${field} innehåller en e-postadress utanför PACT (${match[0]}). Personuppgifter hör inte hemma i PACT NS; ange order-id-prefix eller företagsnamn i stället.`,
        };
      }
    }
  }
  return { ok: true };
}
