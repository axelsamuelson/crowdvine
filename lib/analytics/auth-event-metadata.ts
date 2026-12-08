/**
 * Privacy-safe metadata for auth email events.
 * Never include full email addresses (no "@" in values).
 */

export function emailDomainFromAddress(email: string | null | undefined): string | null {
  const raw = String(email ?? "").trim().toLowerCase();
  if (!raw.includes("@")) return null;
  const domain = raw.split("@")[1]?.trim() || "";
  if (!domain || domain.includes("@")) return null;
  return domain;
}

export function buildAuthEmailLinkSentMetadata(input: {
  source?: string;
  email?: string | null;
}): Record<string, unknown> {
  const domain = emailDomainFromAddress(input.email);
  return {
    source: (input.source ?? "checkout").trim() || "checkout",
    ...(domain ? { email_domain: domain } : {}),
  };
}

export function buildAuthEmailStepAbandonedMetadata(input: {
  lastField?: string | null;
  email?: string | null;
}): Record<string, unknown> {
  const domain = emailDomainFromAddress(input.email);
  const last_field = String(input.lastField ?? "").trim() || "email";
  return {
    last_field,
    ...(domain ? { email_domain: domain } : {}),
  };
}

/** Assert helper for tests — true if any string value contains "@". */
export function metadataContainsAtSign(metadata: Record<string, unknown>): boolean {
  return Object.values(metadata).some(
    (v) => typeof v === "string" && v.includes("@"),
  );
}
