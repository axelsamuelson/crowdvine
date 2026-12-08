/**
 * Strip auth/PII query params from analytics page_url / referrer.
 * Keeps marketing params (utm_*, etc.). Never log raw tokens or emails in URLs.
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

/**
 * Remove sensitive query keys from a URL string. Returns the input unchanged
 * when there is no query string / nothing to strip. Never throws.
 */
export function scrubSensitiveUrlParams(
  url: string | null | undefined,
): string | null {
  if (url == null) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;

  const qIndex = trimmed.indexOf("?");
  if (qIndex < 0) return trimmed;

  const before = trimmed.slice(0, qIndex);
  const afterQ = trimmed.slice(qIndex + 1);
  const hashIndex = afterQ.indexOf("#");
  const queryPart = hashIndex >= 0 ? afterQ.slice(0, hashIndex) : afterQ;
  const hashPart = hashIndex >= 0 ? afterQ.slice(hashIndex) : "";

  if (!queryPart) return trimmed;

  try {
    const params = new URLSearchParams(queryPart);
    let removed = false;
    for (const key of [...params.keys()]) {
      if (SENSITIVE_ANALYTICS_QUERY_PARAMS.has(key.toLowerCase())) {
        params.delete(key);
        removed = true;
      }
    }
    if (!removed) return trimmed;
    const nextQuery = params.toString();
    return nextQuery ? `${before}?${nextQuery}${hashPart}` : `${before}${hashPart}`;
  } catch {
    // Heuristic fallback if URLSearchParams fails on exotic input.
    const kept = queryPart
      .split("&")
      .filter((pair) => {
        const rawKey = decodeURIComponent(
          (pair.split("=")[0] ?? "").trim(),
        ).toLowerCase();
        return rawKey && !SENSITIVE_ANALYTICS_QUERY_PARAMS.has(rawKey);
      });
    return kept.length > 0
      ? `${before}?${kept.join("&")}${hashPart}`
      : `${before}${hashPart}`;
  }
}
