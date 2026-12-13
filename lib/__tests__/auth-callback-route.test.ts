import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest, NextResponse } from "next/server";
import {
  AUTH_ANALYTICS_SESSION_COOKIE,
  AUTH_FLOW_COOKIE,
  AUTH_NEXT_COOKIE,
  AUTH_WALL_REASON_COOKIE,
  clearAuthFlowCookieClient,
  normalizeClientAnalyticsSessionId,
  shouldPairCheckoutOnAuthCodeError,
  shouldUseCheckoutAuthAnalytics,
} from "@/lib/auth/auth-flow-cookies";
import { clearAuthFlowCookie } from "@/lib/auth/finalize-signup";

const finalizeSignupAfterAuth = vi.fn();
const clearAuthAnalyticsCookies = vi.fn();
const clearAuthFlowCookieMock = vi.fn();
const clearAuthNextCookie = vi.fn();
const readAuthAnalyticsCookiesFromRequest = vi.fn();
const signupCookiesFromRequest = vi.fn();
const verifyOtp = vi.fn();
const getUser = vi.fn();

vi.mock("@supabase/ssr", () => ({
  createServerClient: () => ({
    auth: {
      verifyOtp: (...args: unknown[]) => verifyOtp(...args),
      getUser: (...args: unknown[]) => getUser(...args),
    },
  }),
}));

vi.mock("@/lib/auth/finalize-signup", async () => {
  const actual = await vi.importActual<
    typeof import("@/lib/auth/finalize-signup")
  >("@/lib/auth/finalize-signup");
  return {
    ...actual,
    finalizeSignupAfterAuth: (...args: unknown[]) =>
      finalizeSignupAfterAuth(...args),
    clearAuthAnalyticsCookies: (...args: unknown[]) =>
      clearAuthAnalyticsCookies(...args),
    clearAuthFlowCookie: (...args: unknown[]) => {
      clearAuthFlowCookieMock(...args);
      return actual.clearAuthFlowCookie(
        ...(args as [Parameters<typeof actual.clearAuthFlowCookie>[0]]),
      );
    },
    clearAuthNextCookie: (...args: unknown[]) => clearAuthNextCookie(...args),
    readAuthAnalyticsCookiesFromRequest: (...args: unknown[]) =>
      readAuthAnalyticsCookiesFromRequest(...args),
    signupCookiesFromRequest: (...args: unknown[]) =>
      signupCookiesFromRequest(...args),
  };
});

const VALID_SID = "session_1730000000000_abc12defg";

function cookieHeader(parts: Record<string, string>): string {
  return Object.entries(parts)
    .map(([k, v]) => `${k}=${v}`)
    .join("; ");
}

function makeCallbackRequest(opts: {
  search?: string;
  cookies?: Record<string, string>;
}) {
  const url = `https://example.com/auth/callback${opts.search ?? ""}`;
  const headers: Record<string, string> = {};
  if (opts.cookies) headers.cookie = cookieHeader(opts.cookies);
  return new NextRequest(url, { headers });
}

describe("GET /auth/callback Saga5/6 next gate", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon-test-key";
    signupCookiesFromRequest.mockReturnValue({
      visitorId: null,
      firstTouchCookie: null,
      countryCode: null,
      cartSessionId: null,
    });
    readAuthAnalyticsCookiesFromRequest.mockReturnValue({
      analyticsSessionId: VALID_SID,
      wallReason: "existing_account",
    });
    verifyOtp.mockResolvedValue({ error: null });
    getUser.mockResolvedValue({
      data: { user: { id: "user-1", email: "u@example.com" } },
    });
    finalizeSignupAfterAuth.mockResolvedValue({ ok: true });
  });

  it("rawQueryNextParam rejects missing/invalid and accepts checkout paths", async () => {
    const { rawQueryNextParam } = await import("@/app/auth/callback/route");
    expect(rawQueryNextParam(null)).toBeNull();
    expect(rawQueryNextParam("")).toBeNull();
    expect(rawQueryNextParam("//evil")).toBeNull();
    expect(rawQueryNextParam("/checkout")).toBe("/checkout");
    expect(rawQueryNextParam("/checkout/success")).toBe("/checkout/success");
  });

  it("without ?next: redirects via cv_auth_next but does not count as checkout", async () => {
    const { GET } = await import("@/app/auth/callback/route");
    const res = await GET(
      makeCallbackRequest({
        search: "?token_hash=th&type=email",
        cookies: {
          [AUTH_NEXT_COOKIE]: "/checkout",
          [AUTH_FLOW_COOKIE]: "checkout",
          [AUTH_ANALYTICS_SESSION_COOKIE]: VALID_SID,
          [AUTH_WALL_REASON_COOKIE]: "existing_account",
        },
      }),
    );

    expect(res.status).toBeGreaterThanOrEqual(300);
    expect(res.status).toBeLessThan(400);
    const location = res.headers.get("location") ?? "";
    // (b) UX redirect uses cookie → /checkout
    expect(location).toMatch(/\/checkout$/);
    // but pairing does not invent query next
    expect(finalizeSignupAfterAuth).toHaveBeenCalledWith(
      expect.objectContaining({
        source: "magic_link",
        analyticsSessionId: null,
      }),
    );
    expect(clearAuthAnalyticsCookies).not.toHaveBeenCalled();
  });

  it("without ?next and without cookie: redirects to /", async () => {
    const { postAuthRedirectTarget } = await import(
      "@/app/auth/callback/route"
    );
    expect(postAuthRedirectTarget(null, null)).toBe("/");
    expect(postAuthRedirectTarget(null, "/checkout")).toBe("/checkout");
    expect(postAuthRedirectTarget("/account", "/checkout")).toBe("/account");
  });

  it("without ?next on PKCE hop: does not forward next=/checkout from cookie", async () => {
    const { GET } = await import("@/app/auth/callback/route");
    const res = await GET(
      makeCallbackRequest({
        search: "?code=pkce-code",
        cookies: {
          [AUTH_NEXT_COOKIE]: "/checkout",
          [AUTH_FLOW_COOKIE]: "checkout",
        },
      }),
    );
    const location = res.headers.get("location") ?? "";
    expect(location).toContain("/auth/pkce");
    expect(location).toContain("code=pkce-code");
    expect(location).not.toMatch(/[?&]next=/);
    expect(finalizeSignupAfterAuth).not.toHaveBeenCalled();
    expect(clearAuthAnalyticsCookies).not.toHaveBeenCalled();
  });

  it("with ?next=/checkout + cv_auth_flow: counts as checkout and clears pairing cookies", async () => {
    const { GET } = await import("@/app/auth/callback/route");
    const res = await GET(
      makeCallbackRequest({
        search: "?token_hash=th&type=email&next=/checkout",
        cookies: {
          [AUTH_FLOW_COOKIE]: "checkout",
          [AUTH_ANALYTICS_SESSION_COOKIE]: VALID_SID,
          [AUTH_WALL_REASON_COOKIE]: "existing_account",
        },
      }),
    );
    const location = res.headers.get("location") ?? "";
    expect(location).toContain("/checkout");

    expect(finalizeSignupAfterAuth).toHaveBeenCalledWith(
      expect.objectContaining({
        source: "checkout_magic_link",
        analyticsSessionId: VALID_SID,
        wallReason: "existing_account",
      }),
    );
    expect(clearAuthAnalyticsCookies).toHaveBeenCalledTimes(1);
  });

  it("verifyOtp failure clears cv_auth_flow", async () => {
    verifyOtp.mockResolvedValueOnce({
      error: { message: "invalid token" },
    });
    const { GET } = await import("@/app/auth/callback/route");
    await GET(
      makeCallbackRequest({
        search: "?token_hash=th&type=email&next=/checkout",
        cookies: { [AUTH_FLOW_COOKIE]: "checkout" },
      }),
    );
    expect(clearAuthFlowCookieMock).toHaveBeenCalled();
    expect(finalizeSignupAfterAuth).not.toHaveBeenCalled();
  });
});

describe("auth-code-error emailRedirectTo (raw ?next only)", () => {
  it("includes next=/checkout when query has ?next=/checkout", async () => {
    const { buildAuthCodeErrorEmailRedirectTo } = await import(
      "@/app/auth/auth-code-error/auth-code-error-client"
    );
    const url = buildAuthCodeErrorEmailRedirectTo(
      "https://example.test",
      "/checkout",
    );
    expect(url).toBe(
      "https://example.test/auth/callback?next=%2Fcheckout",
    );
    expect(url).toContain("next=%2Fcheckout");
  });

  it("omits next when query lacks ?next even if cv_auth_next=/checkout and flow=checkout", async () => {
    const {
      buildAuthCodeErrorEmailRedirectTo,
      redirectTarget,
      rawQueryNext,
    } = await import("@/app/auth/auth-code-error/auth-code-error-client");

    // Simulate cookies present for redirect UX / prior checkout flow — must not
    // leak into the magic-link emailRedirectTo query.
    const jar = new Map<string, string>([
      [AUTH_NEXT_COOKIE, encodeURIComponent("/checkout")],
      [AUTH_FLOW_COOKIE, "checkout"],
    ]);
    vi.stubGlobal("document", {
      get cookie() {
        return [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
      },
      set cookie(_raw: string) {},
    });
    vi.stubGlobal("window", { location: { protocol: "https:" } });

    const rawNext = rawQueryNext(null);
    expect(rawNext).toBeNull();
    // redirectTarget may still recover checkout for router.replace only
    expect(redirectTarget(rawNext)).toBe("/checkout");

    const url = buildAuthCodeErrorEmailRedirectTo(
      "https://example.test",
      rawNext,
    );
    expect(url).toBe("https://example.test/auth/callback");
    expect(url).not.toContain("next=");

    vi.unstubAllGlobals();
  });
});

describe("auth-code-error checkout decision without writing flow", () => {
  it("pairs on raw ?next + valid sid cookie without requiring cv_auth_flow", () => {
    expect(
      shouldPairCheckoutOnAuthCodeError({
        rawNext: "/checkout",
        analyticsSessionId: VALID_SID,
      }),
    ).toBe(true);
    expect(
      shouldPairCheckoutOnAuthCodeError({
        rawNext: "/checkout",
        analyticsSessionId: null,
      }),
    ).toBe(false);
    expect(
      shouldPairCheckoutOnAuthCodeError({
        rawNext: null,
        analyticsSessionId: VALID_SID,
      }),
    ).toBe(false);
    // Still not checkout for callback/pkce without flow:
    expect(
      shouldUseCheckoutAuthAnalytics({
        authFlowCookie: null,
        rawNext: "/checkout",
      }),
    ).toBe(false);
  });

  it("clearAuthFlowCookie expires cv_auth_flow on response", () => {
    const res = NextResponse.json({ ok: true });
    clearAuthFlowCookie(res);
    expect(res.cookies.get(AUTH_FLOW_COOKIE)?.value).toBe("");
  });

  it("clearAuthFlowCookieClient removes flow while leaving sid", () => {
    const jar = new Map<string, string>();
    vi.stubGlobal("document", {
      get cookie() {
        return [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
      },
      set cookie(raw: string) {
        const [pair] = raw.split(";");
        const eq = pair.indexOf("=");
        const name = pair.slice(0, eq).trim();
        const value = pair.slice(eq + 1).trim();
        if (raw.includes("Max-Age=0")) {
          jar.delete(name);
          return;
        }
        jar.set(name, value);
      },
    });
    vi.stubGlobal("window", { location: { protocol: "https:" } });
    jar.set(AUTH_FLOW_COOKIE, "checkout");
    jar.set(AUTH_ANALYTICS_SESSION_COOKIE, VALID_SID);
    clearAuthFlowCookieClient();
    expect(jar.has(AUTH_FLOW_COOKIE)).toBe(false);
    expect(jar.get(AUTH_ANALYTICS_SESSION_COOKIE)).toBe(VALID_SID);
    expect(normalizeClientAnalyticsSessionId(VALID_SID)).toBe(VALID_SID);
    vi.unstubAllGlobals();
  });
});
