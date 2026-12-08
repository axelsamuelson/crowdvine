import { NextRequest, NextResponse } from "next/server";
import type { AuthEmailWallReason } from "@/lib/analytics/auth-email-step-events";
import {
  clearAuthAnalyticsCookies,
  finalizeSignupAfterAuth,
  readAuthAnalyticsCookiesFromRequest,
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

  const sourceRaw = typeof body?.source === "string" ? body.source : "checkout_otp";
  const allowed: FinalizeSignupSource[] = [
    "checkout_magic_link",
    "magic_link",
    "checkout_otp",
    "checkout",
    "checkout_guest",
    "checkout_silent_guest",
    "dirtywine_open_signup",
  ];
  const source = (allowed.includes(sourceRaw as FinalizeSignupSource)
    ? sourceRaw
    : "checkout_otp") as FinalizeSignupSource;

  const fromCookie = readAuthAnalyticsCookiesFromRequest(request);

  const bodySession =
    typeof body?.analytics_session_id === "string"
      ? body.analytics_session_id.trim().slice(0, 128)
      : null;
  const analyticsSessionId =
    bodySession && !bodySession.startsWith("server_")
      ? bodySession
      : fromCookie.analyticsSessionId;

  const wallReasonRaw =
    typeof body?.wall_reason === "string" ? body.wall_reason.trim() : "";
  const wallReasonFromBody: AuthEmailWallReason | null =
    wallReasonRaw === "existing_account" || wallReasonRaw === "login_required"
      ? wallReasonRaw
      : null;
  const wallReason = wallReasonFromBody ?? fromCookie.wallReason;

  const cookies = signupCookiesFromRequest(request);
  const result = await finalizeSignupAfterAuth({
    userId: user.id,
    email: user.email ?? null,
    visitorId: cookies.visitorId,
    firstTouchCookie: cookies.firstTouchCookie,
    countryCode: cookies.countryCode,
    cartSessionId: cookies.cartSessionId,
    source,
    analyticsSessionId,
    wallReason,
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
  clearAuthAnalyticsCookies(response);
  return response;
}
