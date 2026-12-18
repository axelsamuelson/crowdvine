import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import type { EmailOtpType } from "@supabase/supabase-js";
import {
  AUTH_FLOW_COOKIE,
  AUTH_NEXT_COOKIE,
  shouldUseCheckoutAuthAnalytics,
} from "@/lib/auth/auth-flow-cookies";
import {
  clearAuthAnalyticsCookies,
  clearAuthFlowCookie,
  clearAuthNextCookie,
  finalizeSignupAfterAuth,
  readAuthAnalyticsCookiesFromRequest,
  signupCookiesFromRequest,
} from "@/lib/auth/finalize-signup";

/**
 * Only the query `?next` counts for checkout pairing — never cv_auth_next.
 * Returns a safe absolute-path next, or null when missing/invalid (omit param).
 */
export function rawQueryNextParam(
  raw: string | null | undefined,
): string | null {
  if (typeof raw !== "string") return null;
  const path = raw.trim();
  if (!path.startsWith("/") || path.startsWith("//")) return null;
  return path;
}

/**
 * Where the user is sent after login (not used for checkout analytics).
 * Query ?next → cv_auth_next → `/`.
 */
export function postAuthRedirectTarget(
  queryNext: string | null,
  nextCookie: string | null | undefined,
): string {
  return queryNext ?? rawQueryNextParam(nextCookie) ?? "/";
}

function appendNextIfPresent(url: URL, rawNext: string | null): void {
  if (rawNext) url.searchParams.set("next", rawNext);
}

/**
 * Magic-link / OTP callback.
 *
 * IMPORTANT — shared single-use OTP token:
 * The magic link and the 6-digit email code are the SAME Supabase token.
 * Following the link verifies/consumes it server-side at Supabase, then
 * redirects here with ?code= (PKCE). After that, the 6-digit code from that
 * email is invalid. Do not treat link + code as two independent factors.
 *
 * PKCE `?code=` MUST be exchanged in the browser (/auth/pkce): the
 * code-verifier cookie is set via document.cookie and is often invisible to
 * this Route Handler. Attempting exchangeCodeForSession here first can fail
 * and, depending on Auth behavior, leave the user with a burned token and no
 * working OTP fallback.
 *
 * `?token_hash=&type=` (explicit OTP template links) can be verified here.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const typeParam = searchParams.get("type");
  // (a) Checkout pairing: query ?next only — never cv_auth_next.
  const rawNext = rawQueryNextParam(searchParams.get("next"));
  // (b) Redirect UX: query → cv_auth_next → / (does not count as checkout).
  const redirectTo = postAuthRedirectTarget(
    rawNext,
    request.cookies.get(AUTH_NEXT_COOKIE)?.value,
  );

  const errorUrl = new URL("/auth/auth-code-error", origin);
  appendNextIfPresent(errorUrl, rawNext);
  const emailHint = request.cookies.get("cv_auth_email")?.value;
  if (emailHint) {
    errorUrl.searchParams.set("email", emailHint);
  }

  if (!code && !(tokenHash && typeParam)) {
    const res = NextResponse.redirect(errorUrl);
    clearAuthFlowCookie(res);
    return res;
  }

  // PKCE authorization code → browser exchange only (see file header).
  // Forward query next only (omit when absent); pkce uses cookie for redirect UX.
  if (code) {
    const pkce = new URL("/auth/pkce", origin);
    pkce.searchParams.set("code", code);
    appendNextIfPresent(pkce, rawNext);
    return NextResponse.redirect(pkce);
  }

  let response = NextResponse.redirect(new URL(redirectTo, origin));
  clearAuthNextCookie(response);

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) => {
            response.cookies.set(name, value, options);
          });
        },
      },
    },
  );

  const { error: exchangeError } = await supabase.auth.verifyOtp({
    token_hash: tokenHash!,
    type: typeParam as EmailOtpType,
  });

  if (exchangeError) {
    console.error("[auth/callback] verifyOtp failed:", exchangeError.message);
    const errorRes = NextResponse.redirect(errorUrl);
    // Link/verify failed — clear flow marker only (sid/wall may help recovery).
    clearAuthFlowCookie(errorRes);
    return errorRes;
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user?.id) {
    const cookies = signupCookiesFromRequest(request);
    // Checkout pairing: cv_auth_flow + query ?next only (never cv_auth_next).
    const isCheckout = shouldUseCheckoutAuthAnalytics({
      authFlowCookie: request.cookies.get(AUTH_FLOW_COOKIE)?.value ?? null,
      rawNext,
    });
    const analytics = isCheckout
      ? readAuthAnalyticsCookiesFromRequest(request)
      : { analyticsSessionId: null, wallReason: null };
    // Do not trust user_metadata.signup_source for access — finalize only
    // fills empty portal_access and never changes role/roles.
    await finalizeSignupAfterAuth({
      userId: user.id,
      email: user.email ?? null,
      visitorId: cookies.visitorId,
      firstTouchCookie: cookies.firstTouchCookie,
      countryCode: cookies.countryCode,
      cartSessionId: cookies.cartSessionId,
      source: isCheckout ? "checkout_magic_link" : "magic_link",
      analyticsSessionId: analytics.analyticsSessionId,
      wallReason: analytics.wallReason,
      emitSignupCompleted: true,
    });
    if (isCheckout) {
      clearAuthAnalyticsCookies(response);
    }
  }

  return response;
}
