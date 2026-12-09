/** sessionStorage key for one-shot scroll restore after Ship-to path remap. */
export const SHIP_TO_SCROLL_STORAGE_KEY = "pact:ship-to-scroll-y";

/** Persist scrollY before a full navigation so the twin page can restore it. */
export function saveShipToScrollPosition(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(
      SHIP_TO_SCROLL_STORAGE_KEY,
      String(Math.round(window.scrollY)),
    );
  } catch {
    /* private mode / quota — navigation still works without scroll restore */
  }
}

/**
 * Restore a previously saved scrollY once, then clear the key.
 * Skips when the URL has a hash so #ankare can win.
 * Re-applies after a short delay so late layout (images/RSC) does not wipe it.
 */
export function restoreShipToScrollPositionOnce(): void {
  if (typeof window === "undefined") return;
  if (window.location.hash) return;
  try {
    const raw = window.sessionStorage.getItem(SHIP_TO_SCROLL_STORAGE_KEY);
    if (raw == null) return;
    window.sessionStorage.removeItem(SHIP_TO_SCROLL_STORAGE_KEY);
    const y = Number.parseInt(raw, 10);
    if (!Number.isFinite(y) || y < 0) return;
    const apply = () => window.scrollTo(0, y);
    apply();
    requestAnimationFrame(apply);
    window.setTimeout(apply, 120);
  } catch {
    /* ignore */
  }
}
