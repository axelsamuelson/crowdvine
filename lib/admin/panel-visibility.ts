/**
 * Persist hideable admin left nav / report side panel (localStorage).
 * Always read after mount to avoid SSR/client hydration mismatch.
 */

export const ADMIN_NAV_HIDDEN_KEY = "crowdvine-admin-nav-hidden";
export const ADMIN_REPORT_PANEL_HIDDEN_KEY =
  "crowdvine-admin-report-panel-hidden";

export function readLocalStorageFlag(key: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

export function writeLocalStorageFlag(key: string, hidden: boolean): void {
  if (typeof window === "undefined") return;
  try {
    if (hidden) window.localStorage.setItem(key, "1");
    else window.localStorage.removeItem(key);
  } catch {
    // ignore quota / private mode
  }
}
