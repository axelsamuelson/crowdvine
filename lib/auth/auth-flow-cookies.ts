/**
 * Small client helpers for mid-checkout / magic-link auth cookies.
 *
 * IMPORTANT — shared single-use OTP token:
 * Supabase email OTP sends ONE token that powers BOTH the magic link and the
 * 6-digit code. Clicking the link hits Supabase's verify endpoint and consumes
 * that token (then redirects with ?code= for PKCE). After that, the 6-digit
 * code from the same email is dead. Never assume link and code are independent;
 * on link failure always request a NEW OTP before asking the user to type a code.
 */

export const AUTH_NEXT_COOKIE = "cv_auth_next";
export const AUTH_EMAIL_COOKIE = "cv_auth_email";
/** Client analytics_session_id for pairing auth_email_step_completed (no PII). */
export const AUTH_ANALYTICS_SESSION_COOKIE = "cv_auth_analytics_sid";
/** wall_reason for pairing completed with shown (existing_account|login_required). */
export const AUTH_WALL_REASON_COOKIE = "cv_auth_wall_reason";

/** 30 minutes — enough for magic-link open in a new tab. */
export const AUTH_ANALYTICS_COOKIE_MAX_AGE_SEC = 30 * 60;

export type AuthWallReasonCookieValue = "existing_account" | "login_required";

/** Client analytics session ids look like `session_<ms>_<random>` (never server_*). */
export const CLIENT_ANALYTICS_SESSION_ID_RE = /^session_\d+_[a-z0-9]+$/;

export function normalizeClientAnalyticsSessionId(
  raw: string | null | undefined,
): string | null {
  if (typeof raw !== "string") return null;
  const sid = raw.trim().slice(0, 128);
  if (!CLIENT_ANALYTICS_SESSION_ID_RE.test(sid)) return null;
  return sid;
}

/**
 * Prefer the short-lived cookie sid (prior tab / magic-link) over a freshly
 * minted sessionStorage id in a new tab.
 */
export function pickAuthAnalyticsSessionIdForResend(
  priorFromCookie: string | null | undefined,
  currentFromStorage: string | null | undefined,
): string | null {
  return (
    normalizeClientAnalyticsSessionId(priorFromCookie) ??
    normalizeClientAnalyticsSessionId(currentFromStorage)
  );
}

function secureAttr(): string {
  return typeof window !== "undefined" && window.location.protocol === "https:"
    ? "; Secure"
    : "";
}

export function setAuthNextCookie(path: string): void {
  if (typeof document === "undefined") return;
  document.cookie = `${AUTH_NEXT_COOKIE}=${encodeURIComponent(path)}; Path=/; Max-Age=3600; SameSite=Lax${secureAttr()}`;
}

export function setAuthEmailCookie(email: string): void {
  if (typeof document === "undefined") return;
  const trimmed = email.trim().toLowerCase();
  if (!trimmed.includes("@")) return;
  document.cookie = `${AUTH_EMAIL_COOKIE}=${encodeURIComponent(trimmed)}; Path=/; Max-Age=3600; SameSite=Lax${secureAttr()}`;
}

/**
 * Persist analytics session (+ optional wall_reason) so magic-link / PKCE /
 * auth-code-error can pair auth_email_step_completed with shown (new tabs OK).
 * No email or other PII. Does not invent wall_reason when unknown.
 */
export function setAuthAnalyticsCookies(input: {
  analyticsSessionId: string;
  wallReason?: AuthWallReasonCookieValue | null;
}): void {
  if (typeof document === "undefined") return;
  const sid = normalizeClientAnalyticsSessionId(input.analyticsSessionId);
  if (!sid) return;
  const maxAge = AUTH_ANALYTICS_COOKIE_MAX_AGE_SEC;
  document.cookie = `${AUTH_ANALYTICS_SESSION_COOKIE}=${encodeURIComponent(sid)}; Path=/; Max-Age=${maxAge}; SameSite=Lax${secureAttr()}`;
  if (
    input.wallReason === "existing_account" ||
    input.wallReason === "login_required"
  ) {
    document.cookie = `${AUTH_WALL_REASON_COOKIE}=${encodeURIComponent(input.wallReason)}; Path=/; Max-Age=${maxAge}; SameSite=Lax${secureAttr()}`;
  }
}

export function readAuthCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const prefix = `${name}=`;
  for (const part of document.cookie.split(";")) {
    const s = part.trim();
    if (s.startsWith(prefix)) {
      try {
        return decodeURIComponent(s.slice(prefix.length));
      } catch {
        return s.slice(prefix.length);
      }
    }
  }
  return null;
}

export function readAuthAnalyticsCookiesClient(): {
  analyticsSessionId: string | null;
  wallReason: AuthWallReasonCookieValue | null;
} {
  const sid = normalizeClientAnalyticsSessionId(
    readAuthCookie(AUTH_ANALYTICS_SESSION_COOKIE),
  );
  const raw = readAuthCookie(AUTH_WALL_REASON_COOKIE)?.trim() || "";
  const wallReason: AuthWallReasonCookieValue | null =
    raw === "existing_account" || raw === "login_required" ? raw : null;
  return {
    analyticsSessionId: sid,
    wallReason,
  };
}

/** Checkout email-step paths may attach pairing cookies; B2B etc. must not. */
export function isCheckoutNextPath(nextPath: string | null | undefined): boolean {
  return typeof nextPath === "string" && nextPath.startsWith("/checkout");
}

export function clearAuthEmailCookie(): void {
  if (typeof document === "undefined") return;
  document.cookie = `${AUTH_EMAIL_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`;
}

export function clearAuthNextCookieClient(): void {
  if (typeof document === "undefined") return;
  document.cookie = `${AUTH_NEXT_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`;
}

export function clearAuthAnalyticsCookiesClient(): void {
  if (typeof document === "undefined") return;
  document.cookie = `${AUTH_ANALYTICS_SESSION_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`;
  document.cookie = `${AUTH_WALL_REASON_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`;
}
