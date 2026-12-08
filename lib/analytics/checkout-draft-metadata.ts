import type { ZoneDeliveryLines } from "@/lib/checkout/user-zone-delivery-template";

/**
 * Privacy-safe checkout field snapshot for analytics.
 * Never includes name, email, phone, street, city, or birth date — only booleans
 * and non-PII codes (country/region) plus postal_prefix (first 3 digits) when relevant.
 */
export type CheckoutFieldFlags = {
  has_full_name: boolean;
  has_email: boolean;
  has_phone: boolean;
  has_street: boolean;
  has_city: boolean;
  has_postal: boolean;
  country_code: string | null;
  region_code: string | null;
};

/** Snapshot of which checkout form fields are filled (no PII values). */
export function deliveryLinesForAnalytics(
  lines: ZoneDeliveryLines | null | undefined,
): CheckoutFieldFlags {
  if (!lines) {
    return {
      has_full_name: false,
      has_email: false,
      has_phone: false,
      has_street: false,
      has_city: false,
      has_postal: false,
      country_code: null,
      region_code: null,
    };
  }
  const filled = (v: string | null | undefined) => Boolean((v ?? "").trim());
  return {
    has_full_name: filled(lines.fullName),
    has_email: filled(lines.email),
    has_phone: filled(lines.phone),
    has_street: filled(lines.street),
    has_city: filled(lines.city),
    has_postal: filled(lines.postal),
    country_code: filled(lines.countryCode)
      ? (lines.countryCode ?? "").trim().toUpperCase()
      : null,
    region_code: filled(lines.regionCode)
      ? (lines.regionCode ?? "").trim().toUpperCase()
      : null,
  };
}

export function normalizePostalDraft(raw: string | null | undefined): string {
  return (raw ?? "").trim().replace(/\s+/g, "");
}

/** Digits-only postal draft for analytics (no letters/spaces). */
export function postalDigitsOnly(raw: string | null | undefined): string {
  return (raw ?? "").replace(/\D/g, "");
}

export function postalDraftAnalytics(raw: string | null | undefined): {
  /** First 3 digits only when available — never full postcode. */
  postal_prefix?: string;
  digits: number;
  complete: boolean;
} | null {
  const digitsOnly = postalDigitsOnly(raw);
  if (!digitsOnly) return null;
  const out: {
    postal_prefix?: string;
    digits: number;
    complete: boolean;
  } = {
    digits: digitsOnly.length,
    complete: /^\d{5}$/.test(digitsOnly),
  };
  if (digitsOnly.length >= 3) {
    out.postal_prefix = digitsOnly.slice(0, 3);
  }
  return out;
}

/**
 * Infer missing required fields for the current checkout step (for abandon reason).
 */
export function missingCheckoutFields(
  step: string,
  flags: CheckoutFieldFlags,
  extras?: { has_dob?: boolean; has_terms?: boolean },
): string[] {
  const missing: string[] = [];
  if (step === "postal" || step === "delivery") {
    if (!flags.has_postal) missing.push("postal");
  }
  if (step === "delivery") {
    if (!flags.has_street) missing.push("street");
    if (!flags.has_city) missing.push("city");
    if (!flags.has_full_name) missing.push("full_name");
    if (!flags.has_email) missing.push("email");
  }
  if (step === "age_terms") {
    if (!extras?.has_dob) missing.push("date_of_birth");
    if (!extras?.has_terms) missing.push("terms");
  }
  return missing;
}

/** Compact summary for admin event timelines (privacy-safe). */
export function formatCheckoutDraftSummary(meta: Record<string, unknown>): string {
  const parts: string[] = [];

  const reason =
    typeof meta.abandon_reason === "string"
      ? meta.abandon_reason
      : typeof meta.reason === "string"
        ? meta.reason
        : null;
  const field = typeof meta.field === "string" ? meta.field : null;
  const code = typeof meta.code === "string" ? meta.code : null;
  if (reason) {
    const detail = [field, code].filter(Boolean).join("/");
    parts.push(detail ? `${reason} (${detail})` : reason);
  } else if (code) {
    parts.push(field ? `${code} · ${field}` : code);
  }

  const filledLabels: string[] = [];
  if (meta.has_full_name === true) filledLabels.push("namn");
  if (meta.has_email === true) filledLabels.push("e-post");
  if (meta.has_phone === true) filledLabels.push("telefon");
  if (meta.has_street === true) filledLabels.push("gata");
  if (meta.has_city === true) filledLabels.push("ort");
  if (meta.has_postal === true || meta.postal_complete === true) {
    filledLabels.push("postnr");
  }
  if (filledLabels.length > 0) {
    parts.push(`ifyllt: ${filledLabels.join(", ")}`);
  }

  // Prefer postal_prefix; if legacy postal_digits appears, show only first 3.
  const postalPrefixRaw =
    typeof meta.postal_prefix === "string"
      ? meta.postal_prefix.trim()
      : typeof meta.postal_digits === "string"
        ? meta.postal_digits.trim()
        : typeof meta.postal === "string" && /^\d+$/.test(meta.postal.trim())
          ? meta.postal.trim()
          : "";
  const postalPrefix = postalPrefixRaw.replace(/\D/g, "").slice(0, 3);
  const postalIncomplete =
    Boolean(postalPrefix) &&
    (meta.postal_complete === false || meta.complete === false);
  if (postalPrefix) {
    const digitCount =
      typeof meta.digits === "number" ? meta.digits : postalPrefix.length;
    if (postalIncomplete) {
      parts.push(`postnr ${postalPrefix} (${digitCount} siffror, ofullständigt)`);
    } else {
      parts.push(`postnr ${postalPrefix}`);
    }
  }

  if (meta.has_date_of_birth === true || meta.dob_filled === true) {
    parts.push("födelsedatum ifyllt");
  }

  if (typeof meta.step === "string" && meta.step.trim() && parts.length === 0) {
    parts.push(`steg: ${meta.step}`);
  } else if (
    typeof meta.phase === "string" &&
    meta.phase.trim() &&
    parts.length === 0
  ) {
    parts.push(`fas: ${meta.phase}`);
  }

  const requiredQty =
    typeof meta.required_quantity === "number"
      ? meta.required_quantity
      : typeof meta.needed_total === "number"
        ? meta.needed_total
        : null;
  if (requiredQty != null && requiredQty > 0) {
    parts.push(`krav: ${requiredQty} flaskor`);
  }

  return parts.join(" · ");
}
