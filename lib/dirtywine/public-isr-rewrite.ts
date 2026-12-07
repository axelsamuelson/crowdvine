/**
 * Dirty Wine public ISR routes that must not share PACT's force-static HTML.
 *
 * Middleware rewrites dirtywine.se `/`, `/vin`, `/wine` onto internal `/dw…`
 * paths (browser URL unchanged). Direct hits to `/dw…` always 404 so the
 * B2B view cannot leak on pactwines.com.
 */

export const DIRTYWINE_INTERNAL_ISR_PREFIX = "/dw";

const PUBLIC_TO_INTERNAL: Readonly<Record<string, string>> = {
  "/": "/dw",
  "/vin": "/dw/vin",
  "/wine": "/dw/wine",
};

/** Public paths that get a Dirty Wine–specific ISR shell. */
export function isDirtywinePublicIsrPath(pathname: string): boolean {
  return Object.prototype.hasOwnProperty.call(PUBLIC_TO_INTERNAL, pathname);
}

/** Internal rewrite target for a Dirty Wine public ISR path, or null. */
export function dirtywinePublicPathToInternal(
  pathname: string,
): string | null {
  return PUBLIC_TO_INTERNAL[pathname] ?? null;
}

/** True for the internal DW ISR tree (must not be reachable via public URL). */
export function isDirtywineInternalIsrPath(pathname: string): boolean {
  return (
    pathname === DIRTYWINE_INTERNAL_ISR_PREFIX ||
    pathname.startsWith(`${DIRTYWINE_INTERNAL_ISR_PREFIX}/`)
  );
}
