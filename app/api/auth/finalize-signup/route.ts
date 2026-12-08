import { NextRequest, NextResponse } from "next/server";
import {
  clearAuthAnalyticsCookies,
  finalizeSignupAfterAuth,
  readAuthAnalyticsCookiesFromRequest,
  resolveFinalizeAnalyticsPairing,
  signupCookiesFromRequest,
  type FinalizeSignupSource,
} from "@/lib/auth/finalize-signup";
import { getCurrentUser } from "@/lib/supabase-server";

/**
 * POST /api/auth/finalize-signup
 * Called from client OTP / PKCE recovery after session is established in the browser.
 */
export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as {
    source?: unknown;
    emit_signup_completed?: unknown;
    analytics_session_id?: unknown;
    wall_reason?: unknown;
  } | null;

  const sourceRaw =
    typeof body?.source === "string" ? body.source.trim() : "";
  const allowed: FinalizeSignupSource[] = [
    "checkout_magic_link",
    "magic_link",
    "checkout_otp",
    "checkout",
    "checkout_guest",
    "checkout_silent_guest",
    "b2b_inquiry_otp",
    "dirtywine_open_signup",
    "unknown",
  ];
  // Missing/unknown source must NOT become checkout_otp (would clear pairing cookies).
  const source = (allowed.includes(sourceRaw as FinalizeSignupSource)
    ? sourceRaw
    : "unknown") as FinalizeSignupSource;

  const fromCookie = readAuthAnalyticsCookiesFromRequest(request);
  const pairing = resolveFinalizeAnalyticsPairing({
    source,
    bodySessionId:
      typeof body?.analytics_session_id === "string"
        ? body.analytics_session_id
        : null,
    bodyWallReason:
      typeof body?.wall_reason === "string" ? body.wall_reason : null,
    cookieSessionId: fromCookie.analyticsSessionId,
    cookieWallReason: fromCookie.wallReason,
  });

  const cookies = signupCookiesFromRequest(request);
  const result = await finalizeSignupAfterAuth({
    userId: user.id,
    email: user.email ?? null,
    visitorId: cookies.visitorId,
    firstTouchCookie: cookies.firstTouchCookie,
    countryCode: cookies.countryCode,
    cartSessionId: cookies.cartSessionId,
    source,
    analyticsSessionId: pairing.analyticsSessionId,
    wallReason: pairing.wallReason,
    emitSignupCompleted: body?.emit_signup_completed !== false,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 500 });
  }

  // Mid-checkout: reconcile session cart (attach user_id, merge prior owned carts).
  try {
    await fetch(new URL("/api/cart/merge", request.url), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        cookie: request.headers.get("cookie") ?? "",
      },
      body: JSON.stringify({ strategy: "auto" }),
    });
  } catch (e) {
    console.warn("[finalize-signup] cart merge:", e);
  }

  const response = NextResponse.json({ ok: true });
  // Never clear checkout pairing cookies for B2B / unknown / non-checkout finalize.
  if (pairing.clearCookies) {
    clearAuthAnalyticsCookies(response);
  }
  return response;
}
