import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import {
  AUTH_ANALYTICS_SESSION_COOKIE,
  AUTH_FLOW_COOKIE,
  AUTH_WALL_REASON_COOKIE,
} from "@/lib/auth/auth-flow-cookies";

const getCurrentUser = vi.fn();
const finalizeSignupAfterAuth = vi.fn();
const clearAuthAnalyticsCookies = vi.fn();
const readAuthAnalyticsCookiesFromRequest = vi.fn();
const resolveFinalizeAnalyticsPairing = vi.fn();
const signupCookiesFromRequest = vi.fn();

vi.mock("@/lib/supabase-server", () => ({
  getCurrentUser: (...args: unknown[]) => getCurrentUser(...args),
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
    readAuthAnalyticsCookiesFromRequest: (...args: unknown[]) =>
      readAuthAnalyticsCookiesFromRequest(...args),
    resolveFinalizeAnalyticsPairing: (...args: unknown[]) =>
      resolveFinalizeAnalyticsPairing(...args),
    signupCookiesFromRequest: (...args: unknown[]) =>
      signupCookiesFromRequest(...args),
  };
});

const VALID_SID = "session_1730000000000_abc12defg";

function makeRequest(body: Record<string, unknown> | null, cookieHeader?: string) {
  const headers: Record<string, string> = {
    "content-type": "application/json",
  };
  if (cookieHeader) headers.cookie = cookieHeader;
  return new NextRequest("http://localhost/api/auth/finalize-signup", {
    method: "POST",
    headers,
    body: body == null ? undefined : JSON.stringify(body),
  });
}

describe("POST /api/auth/finalize-signup source + cookie gate", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: true }),
    );
    getCurrentUser.mockResolvedValue({
      id: "user-1",
      email: "u@example.com",
    });
    finalizeSignupAfterAuth.mockResolvedValue({ ok: true });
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
    // Use real pairing resolver behaviour via importActual defaults — override per test.
    resolveFinalizeAnalyticsPairing.mockImplementation(
      (opts: {
        source: string;
        cookieSessionId?: string | null;
        cookieWallReason?: string | null;
      }) => {
        const useCookies =
          opts.source === "checkout" ||
          opts.source === "checkout_otp" ||
          opts.source === "checkout_magic_link";
        return {
          analyticsSessionId: useCookies ? opts.cookieSessionId ?? null : null,
          wallReason: useCookies ? opts.cookieWallReason ?? null : null,
          clearCookies: useCookies,
        };
      },
    );
  });

  it("missing source becomes unknown and does not clear pairing cookies", async () => {
    const { POST } = await import("@/app/api/auth/finalize-signup/route");
    const cookieHeader = [
      `${AUTH_FLOW_COOKIE}=checkout`,
      `${AUTH_ANALYTICS_SESSION_COOKIE}=${VALID_SID}`,
      `${AUTH_WALL_REASON_COOKIE}=existing_account`,
    ].join("; ");

    const res = await POST(makeRequest({}, cookieHeader));
    expect(res.status).toBe(200);

    expect(resolveFinalizeAnalyticsPairing).toHaveBeenCalledWith(
      expect.objectContaining({ source: "unknown" }),
    );
    expect(finalizeSignupAfterAuth).toHaveBeenCalledWith(
      expect.objectContaining({ source: "unknown" }),
    );
    expect(clearAuthAnalyticsCookies).not.toHaveBeenCalled();
  });

  it("unknown source string does not clear pairing cookies", async () => {
    const { POST } = await import("@/app/api/auth/finalize-signup/route");
    const res = await POST(
      makeRequest({ source: "totally_bogus" }, `${AUTH_FLOW_COOKIE}=checkout`),
    );
    expect(res.status).toBe(200);
    expect(finalizeSignupAfterAuth).toHaveBeenCalledWith(
      expect.objectContaining({ source: "unknown" }),
    );
    expect(clearAuthAnalyticsCookies).not.toHaveBeenCalled();
  });

  it("checkout_otp still clears cookies when pairing says so", async () => {
    const { POST } = await import("@/app/api/auth/finalize-signup/route");
    const res = await POST(
      makeRequest({ source: "checkout_otp" }, `${AUTH_FLOW_COOKIE}=checkout`),
    );
    expect(res.status).toBe(200);
    expect(clearAuthAnalyticsCookies).toHaveBeenCalledTimes(1);
  });
});
