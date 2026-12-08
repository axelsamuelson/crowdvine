import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import type { EmailOtpType } from "@supabase/supabase-js";
import {
  AUTH_FLOW_COOKIE,
  shouldUseCheckoutAuthAnalytics,
} from "@/lib/auth/auth-flow-cookies";
import {
  clearAuthAnalyticsCookies,
  clearAuthNextCookie,
  finalizeSignupAfterAuth,
  readAuthAnalyticsCookiesFromRequest,
  signupCookiesFromRequest,
} from "@/lib/auth/finalize-signup";

/** Redirect target only — must NOT decide checkout analytics pairing. */
function safeNextPath(raw: string | null | undefined): string {
  if (raw && raw.startsWith("/") && !raw.startsWith("//")) return raw;
  return "/checkout";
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
  // RAW next before default — pairing must not treat missing next as /checkout.
  const rawNext =
    searchParams.get("next") ?? request.cookies.get("cv_auth_next")?.value;
  const next = safeNextPath(rawNext);

  const errorUrl = new URL("/auth/auth-code-error", origin);
  errorUrl.searchParams.set("next", next);
  const emailHint = request.cookies.get("cv_auth_email")?.value;
  if (emailHint) {
    errorUrl.searchParams.set("email", emailHint);
  }

  if (!code && !(tokenHash && typeParam)) {
    return NextResponse.redirect(errorUrl);
  }

  // PKCE authorization code → browser exchange only (see file header).
  if (code) {
    const pkce = new URL("/auth/pkce", origin);
    pkce.searchParams.set("code", code);
    pkce.searchParams.set("next", next);
    return NextResponse.redirect(pkce);
  }

  let response = NextResponse.redirect(new URL(next, origin));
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
    return NextResponse.redirect(errorUrl);
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user?.id) {
    const cookies = signupCookiesFromRequest(request);
    const isCheckout = shouldUseCheckoutAuthAnalytics({
      authFlowCookie: request.cookies.get(AUTH_FLOW_COOKIE)?.value ?? null,
      rawNext,
    });
    // Pairing cookies are checkout-only — forgot-password / B2B must not read/clear.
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
