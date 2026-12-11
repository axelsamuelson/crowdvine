import { NextRequest, NextResponse } from "next/server";
import type { AuthEmailWallReason } from "@/lib/analytics/auth-email-step-events";
import type { EventType } from "@/lib/analytics/event-tracker";
import { logUserEventServer } from "@/lib/analytics/log-user-event-server";
import {
  FIRST_TOUCH_KEY,
  GEO_COUNTRY_COOKIE,
  VISITOR_ID_KEY,
  parseFirstTouchPayload,
} from "@/lib/analytics/visitor-identity";
import {
  AUTH_ANALYTICS_SESSION_COOKIE,
  AUTH_FLOW_COOKIE,
  AUTH_WALL_REASON_COOKIE,
  normalizeClientAnalyticsSessionId,
} from "@/lib/auth/auth-flow-cookies";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { reconcileSessionCartForUser } from "@/lib/cart/reconcile-on-auth";

export type FinalizeSignupSource =
  | "checkout_magic_link"
  | "magic_link"
  | "checkout_otp"
  | "checkout"
  | "checkout_guest"
  | "checkout_silent_guest"
  | "b2b_inquiry_otp"
  | "dirtywine_open_signup"
  | "unknown";

/** Sources that may read/clear checkout email-step pairing cookies. */
export function isCheckoutAuthAnalyticsSource(
  source: FinalizeSignupSource,
): boolean {
  return (
    source === "checkout" ||
    source === "checkout_otp" ||
    source === "checkout_magic_link"
  );
}

/**
 * Resolve pairing fields for finalize-signup.
 * Checkout sources may fall back to cookies; B2B / other sources never do.
 */
export function resolveFinalizeAnalyticsPairing(opts: {
  source: FinalizeSignupSource;
  bodySessionId?: string | null;
  bodyWallReason?: string | null;
  cookieSessionId?: string | null;
  cookieWallReason?: AuthEmailWallReason | null;
}): {
  analyticsSessionId: string | null;
  wallReason: AuthEmailWallReason | null;
  clearCookies: boolean;
} {
  const useCookies = isCheckoutAuthAnalyticsSource(opts.source);
  const bodySession = normalizeClientAnalyticsSessionId(opts.bodySessionId);
  const cookieSession = useCookies
    ? normalizeClientAnalyticsSessionId(opts.cookieSessionId)
    : null;

  const wallRaw =
    typeof opts.bodyWallReason === "string" ? opts.bodyWallReason.trim() : "";
  const wallFromBody: AuthEmailWallReason | null =
    wallRaw === "existing_account" || wallRaw === "login_required"
      ? wallRaw
      : null;
  const wallReason = useCookies
    ? (wallFromBody ?? opts.cookieWallReason ?? null)
    : wallFromBody;

  return {
    analyticsSessionId: bodySession ?? cookieSession,
    wallReason,
    clearCookies: useCookies,
  };
}

/** Silent ensure-session account creation — not an OTP email-step completion. */
function isSilentGuestSource(source: FinalizeSignupSource): boolean {
  return source === "checkout_silent_guest" || source === "checkout_guest";
}

function isPortalAccessEmpty(access: unknown): boolean {
  if (access == null) return true;
  if (!Array.isArray(access)) return true;
  return access.length === 0;
}

/**
 * Shared post-auth steps for magic-link callback and mid-checkout OTP.
 * Idempotent enough to call from both paths (profile upsert; cart reconcile).
 *
 * Access: never trusts user_metadata. If portal_access is empty on first
 * confirmation, set ['business'] only — never modify role or roles.
 */
export async function finalizeSignupAfterAuth(opts: {
  userId: string;
  email?: string | null;
  /** Raw cookie header value or decoded visitor id */
  visitorId?: string | null;
  firstTouchCookie?: string | null;
  countryCode?: string | null;
  cartSessionId?: string | null;
  source: FinalizeSignupSource;
  /**
   * Client analytics_session_id so OTP/magic-link completed pairs with shown
   * (analytics_sessions_clean drops server_* ids).
   */
  analyticsSessionId?: string | null;
  /** Same wall_reason as auth_email_step_shown when OTP wall was shown. */
  wallReason?: AuthEmailWallReason | null;
  /** When false, skip analytics (caller emits client-side). Default true. */
  emitSignupCompleted?: boolean;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const sbAdmin = getSupabaseAdmin();

    const { data: existing } = await sbAdmin
      .from("profiles")
      .select("id, portal_access")
      .eq("id", opts.userId)
      .maybeSingle();

    const profileRow: Record<string, unknown> = {
      id: opts.userId,
      email: opts.email?.trim() ? opts.email.trim() : null,
    };

    // First confirmation with no portal yet → Dirty Wine business access only.
    // Do not touch role / roles. Do not use user_metadata.signup_source.
    if (isPortalAccessEmpty(existing?.portal_access)) {
      profileRow.portal_access = ["business"];
    }

    await sbAdmin.from("profiles").upsert(profileRow, { onConflict: "id" });

    const cartSessionId = opts.cartSessionId?.trim() || null;
    if (cartSessionId) {
      try {
        await reconcileSessionCartForUser({
          userId: opts.userId,
          sessionId: cartSessionId,
        });
      } catch (cartErr) {
        console.warn(
          "[finalize-signup] cart reconcile:",
          cartErr instanceof Error ? cartErr.message : cartErr,
        );
      }
    }

    if (opts.emitSignupCompleted !== false) {
      const visitorId =
        typeof opts.visitorId === "string" && opts.visitorId.trim()
          ? (() => {
              try {
                return decodeURIComponent(opts.visitorId.trim());
              } catch {
                return opts.visitorId.trim();
              }
            })()
          : null;
      const firstTouch = parseFirstTouchPayload(opts.firstTouchCookie ?? null);
      const silentGuest = isSilentGuestSource(opts.source);
      const eventType: EventType = silentGuest
        ? "auth_silent_guest_account_created"
        : "auth_email_step_completed";
      const source = silentGuest ? "checkout_silent_guest" : opts.source;
      const analyticsSessionId = normalizeClientAnalyticsSessionId(
        opts.analyticsSessionId,
      );
      const wallReason =
        !silentGuest &&
        (opts.wallReason === "existing_account" ||
          opts.wallReason === "login_required")
          ? opts.wallReason
          : null;

      void logUserEventServer({
        userId: opts.userId,
        visitorId,
        countryCode: opts.countryCode ?? null,
        firstTouch,
        sessionId: analyticsSessionId,
        eventType,
        eventCategory: "auth",
        metadata: {
          user_id: opts.userId,
          source,
          ...(wallReason ? { wall_reason: wallReason } : {}),
          ...(visitorId ? { visitor_id: visitorId } : {}),
        },
      });
    }

    return { ok: true };
  } catch (e) {
    console.error("[finalize-signup]", e);
    return {
      ok: false,
      error: e instanceof Error ? e.message : "finalize failed",
    };
  }
}

/** Read visitor / cart cookies from a Next request. */
export function signupCookiesFromRequest(request: NextRequest): {
  visitorId: string | null;
  firstTouchCookie: string | null;
  countryCode: string | null;
  cartSessionId: string | null;
} {
  const visitorIdRaw = request.cookies.get(VISITOR_ID_KEY)?.value ?? null;
  const countryRaw = request.cookies.get(GEO_COUNTRY_COOKIE)?.value ?? null;
  const countryCode =
    countryRaw &&
    /^[A-Z]{2}$/i.test(countryRaw.trim()) &&
    countryRaw.trim().toUpperCase() !== "XX"
      ? countryRaw.trim().toUpperCase()
      : null;
  return {
    visitorId: visitorIdRaw,
    firstTouchCookie: request.cookies.get(FIRST_TOUCH_KEY)?.value ?? null,
    countryCode,
    cartSessionId: request.cookies.get("cv_cart_id")?.value ?? null,
  };
}

/**
 * Read short-lived auth analytics pairing cookies (set at OTP send).
 * Survives magic-link open in a new tab; no PII.
 */
export function readAuthAnalyticsCookiesFromRequest(request: NextRequest): {
  analyticsSessionId: string | null;
  wallReason: AuthEmailWallReason | null;
} {
  const sidRaw =
    request.cookies.get(AUTH_ANALYTICS_SESSION_COOKIE)?.value?.trim() || "";
  let sid = sidRaw;
  try {
    sid = decodeURIComponent(sidRaw);
  } catch {
    // keep raw
  }
  const analyticsSessionId = normalizeClientAnalyticsSessionId(sid);

  const wallRaw =
    request.cookies.get(AUTH_WALL_REASON_COOKIE)?.value?.trim() || "";
  let wallDecoded = wallRaw;
  try {
    wallDecoded = decodeURIComponent(wallRaw);
  } catch {
    // keep raw
  }
  const wallReason: AuthEmailWallReason | null =
    wallDecoded === "existing_account" || wallDecoded === "login_required"
      ? wallDecoded
      : null;

  return { analyticsSessionId, wallReason };
}

/** Clear only cv_auth_flow (keep sid/wall for OTP recovery after link/PKCE failure). */
export function clearAuthFlowCookie(response: NextResponse): void {
  response.cookies.set(AUTH_FLOW_COOKIE, "", {
    path: "/",
    maxAge: 0,
    sameSite: "lax",
  });
}

export function clearAuthAnalyticsCookies(response: NextResponse): void {
  response.cookies.set(AUTH_ANALYTICS_SESSION_COOKIE, "", {
    path: "/",
    maxAge: 0,
    sameSite: "lax",
  });
  response.cookies.set(AUTH_WALL_REASON_COOKIE, "", {
    path: "/",
    maxAge: 0,
    sameSite: "lax",
  });
  clearAuthFlowCookie(response);
}

/** Clears next/email only — analytics pairing cookies are cleared separately for checkout. */
export function clearAuthNextCookie(response: NextResponse): void {
  response.cookies.set("cv_auth_next", "", {
    path: "/",
    maxAge: 0,
    sameSite: "lax",
  });
  response.cookies.set("cv_auth_email", "", {
    path: "/",
    maxAge: 0,
    sameSite: "lax",
  });
}
