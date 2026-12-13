/**
 * Mirror of SQL `analytics_path_from_url` (migrations/300 + 324).
 * Path only — no query/hash. Homepage is `'/'`, never null when input is `/`
 * or `https://host/` / `https://host/?utm=…`.
 */
export function analyticsPathFromUrl(
  pageUrl: string | null | undefined,
): string | null {
  if (pageUrl == null) return null;
  const trimmed = pageUrl.trim();
  if (!trimmed) return null;

  let rawPath: string | null;

  if (/^https?:\/\//i.test(trimmed)) {
    const withPath = trimmed.match(/:\/\/[^/]+(\/[^?#]*)/);
    if (withPath?.[1] != null) {
      rawPath = withPath[1];
    } else if (/^https?:\/\/[^/?#]+\/?([?#]|$)/i.test(trimmed)) {
      rawPath = "/";
    } else {
      rawPath = null;
    }
  } else {
    const beforeHash = trimmed.split("#", 1)[0] ?? "";
    const beforeQuery = beforeHash.split("?", 1)[0] ?? "";
    rawPath = beforeQuery === "" ? null : beforeQuery;
  }

  if (rawPath == null) return null;
  if (rawPath === "/" || rawPath === "") return "/";

  const stripped = rawPath.replace(/\/$/, "");
  return stripped === "" ? "/" : stripped;
}
