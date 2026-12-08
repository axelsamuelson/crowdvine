import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import {
  AUTH_ANALYTICS_SESSION_COOKIE,
  AUTH_FLOW_COOKIE,
  AUTH_NEXT_COOKIE,
  AUTH_WALL_REASON_COOKIE,
} from "@/lib/auth/auth-flow-cookies";

const finalizeSignupAfterAuth = vi.fn();
const clearAuthAnalyticsCookies = vi.fn();
const clearAuthFlowCookie = vi.fn();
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
    clearAuthFlowCookie: (...args: unknown[]) => clearAuthFlowCookie(...args),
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

describe("GET /auth/callback Saga5 next gate", () => {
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

  it("without ?next: ignores cv_auth_next=/checkout + cv_auth_flow; does not clear pairing; forwards no next", async () => {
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
    expect(location).not.toMatch(/[?&]next=/);
    expect(location).toMatch(/\/$/); // redirected to /

    expect(finalizeSignupAfterAuth).toHaveBeenCalledWith(
      expect.objectContaining({
        source: "magic_link",
        analyticsSessionId: null,
      }),
    );
    expect(clearAuthAnalyticsCookies).not.toHaveBeenCalled();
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
});
