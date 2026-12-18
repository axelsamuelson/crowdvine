/**
 * Strip auth/PII query + fragment params from analytics page_url / referrer /
 * first_touch landing fields. Keeps marketing params (utm_*, etc.).
 * Never log raw tokens or emails in URLs. Never throws.
 */
export const SENSITIVE_ANALYTICS_QUERY_PARAMS = new Set([
  "email",
  "token",
  "code",
  "token_hash",
  "access_token",
  "refresh_token",
  "otp",
]);

/** Metadata string keys that are treated as URLs (also nested, e.g. first_touch). */
export const URL_LIKE_METADATA_KEYS = new Set([
  "first_landing_page",
  "first_referrer",
  "landing_url",
  "landing_path",
  "page_url",
  "referrer",
  "url",
  "href",
]);

/** Whole-value email (e=a@b.se) — not paths that embed an email in a query. */
const WHOLE_VALUE_EMAIL_RE = /^[^\s@/?#]+@[^\s@/?#]+\.[^\s@/?#]+$/i;

function safeDecodeURIComponent(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

function looksLikeEmail(value: string): boolean {
  const decoded = safeDecodeURIComponent(value).trim();
  return WHOLE_VALUE_EMAIL_RE.test(decoded) || WHOLE_VALUE_EMAIL_RE.test(value.trim());
}

function scrubQueryPairs(
  queryPart: string,
): { query: string; changed: boolean } {
  if (!queryPart) return { query: "", changed: false };

  const params = new URLSearchParams(queryPart);
  let changed = false;
  for (const key of [...params.keys()]) {
    const lower = key.toLowerCase();
    const values = params.getAll(key);
    if (SENSITIVE_ANALYTICS_QUERY_PARAMS.has(lower)) {
      params.delete(key);
      changed = true;
      continue;
    }
    let keyChanged = false;
    const kept: string[] = [];
    for (const v of values) {
      if (looksLikeEmail(v)) {
        keyChanged = true;
        continue;
      }
      // Values that embed paths/URLs (e.g. next=/signup?email=…)
      if (
        v.includes("?") ||
        v.includes("#") ||
        v.includes("%40") ||
        v.includes("@")
      ) {
        const nested = scrubSensitiveUrlParams(v);
        if (nested == null || looksLikeEmail(nested)) {
          keyChanged = true;
          continue;
        }
        if (nested !== v) {
          kept.push(nested);
          keyChanged = true;
          continue;
        }
      }
      kept.push(v);
    }
    if (keyChanged) {
      changed = true;
      params.delete(key);
      for (const v of kept) params.append(key, v);
    }
  }
  return { query: params.toString(), changed };
}

/**
 * Scrub `#access_token=…&refresh_token=…` style fragments (and query-in-hash).
 * Drops sensitive keys; removes the fragment entirely when nothing remains.
 */
function scrubHashFragment(
  hashPart: string,
): { fragment: string; changed: boolean } {
  if (!hashPart) return { fragment: "", changed: false };
  if (hashPart === "#") return { fragment: "", changed: true };

  const body = hashPart.startsWith("#") ? hashPart.slice(1) : hashPart;
  // Path-style hash with query: #/x?email=…
  const qInHash = body.indexOf("?");
  if (qInHash >= 0) {
    const pathBit = body.slice(0, qInHash);
    const { query, changed } = scrubQueryPairs(body.slice(qInHash + 1));
    if (!changed) return { fragment: hashPart, changed: false };
    return {
      fragment: query ? `#${pathBit}?${query}` : `#${pathBit}`,
      changed: true,
    };
  }

  // Implicit OAuth/token dump in fragment: access_token=…&refresh_token=…
  // If any sensitive key was present, drop the whole fragment (don't leave type=bearer etc.).
  if (body.includes("=")) {
    const lowerBody = body.toLowerCase();
    let hadSensitive = false;
    for (const key of SENSITIVE_ANALYTICS_QUERY_PARAMS) {
      if (
        lowerBody.includes(`${key}=`) ||
        lowerBody.startsWith(`${key}=`) ||
        lowerBody.includes(`&${key}=`)
      ) {
        hadSensitive = true;
        break;
      }
    }
    if (hadSensitive) {
      return { fragment: "", changed: true };
    }
    const { query, changed } = scrubQueryPairs(body);
    if (!changed) return { fragment: hashPart, changed: false };
    return { fragment: query ? `#${query}` : "", changed: true };
  }

  // Bare fragment text — if it literally names a sensitive key, drop it.
  const lower = body.toLowerCase();
  for (const key of SENSITIVE_ANALYTICS_QUERY_PARAMS) {
    if (lower.includes(key)) {
      return { fragment: "", changed: true };
    }
  }
  return { fragment: hashPart, changed: false };
}

/**
 * Remove sensitive query/fragment keys and email-looking values from a URL
 * string (absolute or relative). Never throws.
 */
export function scrubSensitiveUrlParams(
  url: string | null | undefined,
): string | null {
  if (url == null) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;

  const hashIndex = trimmed.indexOf("#");
  const qIndex = trimmed.indexOf("?");

  let before = trimmed;
  let queryPart = "";
  let hashPart = "";

  if (qIndex >= 0 && (hashIndex < 0 || qIndex < hashIndex)) {
    before = trimmed.slice(0, qIndex);
    const afterQ = trimmed.slice(qIndex + 1);
    const hInAfter = afterQ.indexOf("#");
    if (hInAfter >= 0) {
      queryPart = afterQ.slice(0, hInAfter);
      hashPart = afterQ.slice(hInAfter);
    } else {
      queryPart = afterQ;
    }
  } else if (hashIndex >= 0) {
    before = trimmed.slice(0, hashIndex);
    hashPart = trimmed.slice(hashIndex);
  } else {
    return trimmed;
  }

  try {
    const { query, changed: qChanged } = scrubQueryPairs(queryPart);
    const { fragment, changed: hChanged } = scrubHashFragment(hashPart);
    if (!qChanged && !hChanged) return trimmed;
    return `${before}${query ? `?${query}` : ""}${fragment}`;
  } catch {
    // Malformed URI / decode blow-ups: strip query + fragment entirely.
    return before || null;
  }
}
