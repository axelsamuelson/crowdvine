import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest, NextResponse } from "next/server";
import {
  AUTH_ANALYTICS_COOKIE_MAX_AGE_SEC,
  AUTH_ANALYTICS_SESSION_COOKIE,
  AUTH_FLOW_COOKIE,
  AUTH_WALL_REASON_COOKIE,
  clearAuthAnalyticsCookiesClient,
  isCheckoutReturnPath,
  normalizeClientAnalyticsSessionId,
  pickAuthAnalyticsSessionIdForResend,
  readAuthAnalyticsCookiesClient,
  setAuthAnalyticsCookies,
  setAuthFlowCheckoutCookie,
  shouldUseCheckoutAuthAnalytics,
} from "@/lib/auth/auth-flow-cookies";
import {
  clearAuthAnalyticsCookies,
  readAuthAnalyticsCookiesFromRequest,
  resolveFinalizeAnalyticsPairing,
} from "@/lib/auth/finalize-signup";

const VALID_SID = "session_1730000000000_abc12defg";
const PRIOR_SID = "session_1720000000000_prior9xyz";
const NEW_TAB_SID = "session_1740000000000_newtab123";

function installDocumentCookieMock() {
  const jar = new Map<string, string>();
  const doc = {
    get cookie() {
      return [...jar.entries()]
        .map(([k, v]) => `${k}=${v}`)
        .join("; ");
    },
    set cookie(raw: string) {
      const [pair] = raw.split(";");
      const eq = pair.indexOf("=");
      if (eq < 0) return;
      const name = pair.slice(0, eq).trim();
      const value = pair.slice(eq + 1).trim();
      if (raw.includes("Max-Age=0")) {
        jar.delete(name);
        return;
      }
      jar.set(name, value);
    },
  };
  vi.stubGlobal("document", doc);
  vi.stubGlobal("window", { location: { protocol: "https:" } });
  return jar;
}

describe("normalizeClientAnalyticsSessionId", () => {
  it("accepts session_<digits>_<alnum> and rejects invalid / server ids", () => {
    expect(normalizeClientAnalyticsSessionId(VALID_SID)).toBe(VALID_SID);
    expect(normalizeClientAnalyticsSessionId("server_abc")).toBeNull();
    expect(normalizeClientAnalyticsSessionId("session_client_123")).toBeNull();
    expect(normalizeClientAnalyticsSessionId("session_abc_123")).toBeNull();
    expect(normalizeClientAnalyticsSessionId("")).toBeNull();
    expect(normalizeClientAnalyticsSessionId(null)).toBeNull();
  });
});

describe("auth analytics pairing cookies", () => {
  beforeEach(() => {
    installDocumentCookieMock();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("setAuthAnalyticsCookies writes 30min SameSite=Lax Secure cookies (no email)", () => {
    const writes: string[] = [];
    vi.stubGlobal("document", {
      get cookie() {
        return "";
      },
      set cookie(raw: string) {
        writes.push(raw);
      },
    });
    vi.stubGlobal("window", { location: { protocol: "https:" } });

    setAuthAnalyticsCookies({
      analyticsSessionId: VALID_SID,
      wallReason: "existing_account",
    });

    expect(writes.some((w) => w.includes(AUTH_ANALYTICS_SESSION_COOKIE))).toBe(
      true,
    );
    expect(writes.some((w) => w.includes(AUTH_WALL_REASON_COOKIE))).toBe(true);
    expect(
      writes.every(
        (w) =>
          w.includes(`Max-Age=${AUTH_ANALYTICS_COOKIE_MAX_AGE_SEC}`) &&
          w.includes("SameSite=Lax") &&
          w.includes("Secure") &&
          w.includes("Path=/") &&
          !w.includes("@"),
      ),
    ).toBe(true);
  });

  it("setAuthAnalyticsCookies clears stale wall_reason when rewriting sid without one", () => {
    setAuthAnalyticsCookies({
      analyticsSessionId: PRIOR_SID,
      wallReason: "existing_account",
    });
    setAuthAnalyticsCookies({
      analyticsSessionId: PRIOR_SID,
      wallReason: null,
    });
    expect(readAuthAnalyticsCookiesClient()).toEqual({
      analyticsSessionId: PRIOR_SID,
      wallReason: null,
    });
  });

  it("client read/clear round-trip", () => {
    setAuthAnalyticsCookies({
      analyticsSessionId: VALID_SID,
      wallReason: "login_required",
    });
    expect(readAuthAnalyticsCookiesClient()).toEqual({
      analyticsSessionId: VALID_SID,
      wallReason: "login_required",
    });
    clearAuthAnalyticsCookiesClient();
    expect(readAuthAnalyticsCookiesClient()).toEqual({
      analyticsSessionId: null,
      wallReason: null,
    });
  });

  it("rejects invalid cookie session ids as null", () => {
    const req = new NextRequest("https://example.com/auth/callback", {
      headers: {
        cookie: `${AUTH_ANALYTICS_SESSION_COOKIE}=session_from_cookie; ${AUTH_WALL_REASON_COOKIE}=existing_account`,
      },
    });
    expect(readAuthAnalyticsCookiesFromRequest(req)).toEqual({
      analyticsSessionId: null,
      wallReason: "existing_account",
    });
  });

  it("server reads valid cookies from request (new-tab magic link)", () => {
    const req = new NextRequest("https://example.com/auth/callback", {
      headers: {
        cookie: `${AUTH_ANALYTICS_SESSION_COOKIE}=${VALID_SID}; ${AUTH_WALL_REASON_COOKIE}=existing_account`,
      },
    });
    expect(readAuthAnalyticsCookiesFromRequest(req)).toEqual({
      analyticsSessionId: VALID_SID,
      wallReason: "existing_account",
    });
  });

  it("server clearAuthAnalyticsCookies expires both cookies on response", () => {
    const res = NextResponse.json({ ok: true });
    clearAuthAnalyticsCookies(res);
    const sid = res.cookies.get(AUTH_ANALYTICS_SESSION_COOKIE);
    const wall = res.cookies.get(AUTH_WALL_REASON_COOKIE);
    expect(sid?.value).toBe("");
    expect(wall?.value).toBe("");
    expect(sid?.maxAge === 0 || sid?.maxAge === undefined).toBe(true);
  });
});

describe("Saga3 pairing behaviours", () => {
  it("1) new tab with prior cookie keeps the prior session id (not a fresh storage id)", () => {
    expect(
      pickAuthAnalyticsSessionIdForResend(PRIOR_SID, NEW_TAB_SID),
    ).toBe(PRIOR_SID);
    expect(
      pickAuthAnalyticsSessionIdForResend(null, NEW_TAB_SID),
    ).toBe(NEW_TAB_SID);
    expect(
      pickAuthAnalyticsSessionIdForResend("server_x", "not-a-session"),
    ).toBeNull();
  });

  it("2) B2B finalize does not read or clear checkout pairing cookies", () => {
    const b2b = resolveFinalizeAnalyticsPairing({
      source: "b2b_inquiry_otp",
      bodySessionId: null,
      bodyWallReason: null,
      cookieSessionId: VALID_SID,
      cookieWallReason: "existing_account",
    });
    expect(b2b).toEqual({
      analyticsSessionId: null,
      wallReason: null,
      clearCookies: false,
    });

    const checkout = resolveFinalizeAnalyticsPairing({
      source: "checkout_otp",
      bodySessionId: null,
      bodyWallReason: null,
      cookieSessionId: VALID_SID,
      cookieWallReason: "login_required",
    });
    expect(checkout).toEqual({
      analyticsSessionId: VALID_SID,
      wallReason: "login_required",
      clearCookies: true,
    });
  });

  it("3) invalid session ids from body or cookie become null", () => {
    expect(
      resolveFinalizeAnalyticsPairing({
        source: "checkout_otp",
        bodySessionId: "server_deadbeef",
        cookieSessionId: "session_not_valid",
        cookieWallReason: "existing_account",
      }),
    ).toMatchObject({
      analyticsSessionId: null,
      wallReason: "existing_account",
      clearCookies: true,
    });

    expect(
      resolveFinalizeAnalyticsPairing({
        source: "checkout_magic_link",
        bodySessionId: VALID_SID,
        cookieSessionId: "junk",
      }),
    ).toMatchObject({
      analyticsSessionId: VALID_SID,
      clearCookies: true,
    });
  });
});

describe("Saga4 checkout pairing gate (callback/pkce/auth-code-error)", () => {
  it("rejects missing next even when flow cookie is checkout (safeNextPath must not decide)", () => {
    expect(
      shouldUseCheckoutAuthAnalytics({
        authFlowCookie: "checkout",
        rawNext: null,
      }),
    ).toBe(false);
    expect(
      shouldUseCheckoutAuthAnalytics({
        authFlowCookie: "checkout",
        rawNext: undefined,
      }),
    ).toBe(false);
  });

  it("rejects /checkoutfoo (startsWith would wrongly match)", () => {
    expect(isCheckoutReturnPath("/checkoutfoo")).toBe(false);
    expect(
      shouldUseCheckoutAuthAnalytics({
        authFlowCookie: "checkout",
        rawNext: "/checkoutfoo",
      }),
    ).toBe(false);
  });

  it("accepts /checkout, /checkout/…, /checkout?… only with flow cookie", () => {
    expect(
      shouldUseCheckoutAuthAnalytics({
        authFlowCookie: "checkout",
        rawNext: "/checkout",
      }),
    ).toBe(true);
    expect(
      shouldUseCheckoutAuthAnalytics({
        authFlowCookie: "checkout",
        rawNext: "/checkout/success",
      }),
    ).toBe(true);
    expect(
      shouldUseCheckoutAuthAnalytics({
        authFlowCookie: "checkout",
        rawNext: "/checkout?step=delivery",
      }),
    ).toBe(true);
    expect(
      shouldUseCheckoutAuthAnalytics({
        authFlowCookie: null,
        rawNext: "/checkout",
      }),
    ).toBe(false);
  });

  it("forgot-password / no cv_auth_flow → no pairing (cookies stay for later checkout)", () => {
    const jar = installDocumentCookieMock();
    setAuthFlowCheckoutCookie();
    setAuthAnalyticsCookies({
      analyticsSessionId: VALID_SID,
      wallReason: "existing_account",
    });
    // Simulate forgot-password: clear only flow (other flows never set it).
    document.cookie = `${AUTH_FLOW_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`;

    const forgotPassword = shouldUseCheckoutAuthAnalytics({
      authFlowCookie: null,
      rawNext: "/forgot-password",
    });
    expect(forgotPassword).toBe(false);

    // Pairing cookies remain untouched when gate is false.
    expect(readAuthAnalyticsCookiesClient()).toEqual({
      analyticsSessionId: VALID_SID,
      wallReason: "existing_account",
    });
    void jar;
  });

  it("finalize-signup without / unknown source does not read or clear cookies", () => {
    const missing = resolveFinalizeAnalyticsPairing({
      source: "unknown",
      bodySessionId: null,
      cookieSessionId: VALID_SID,
      cookieWallReason: "login_required",
    });
    expect(missing).toEqual({
      analyticsSessionId: null,
      wallReason: null,
      clearCookies: false,
    });
  });

  it("clearAuthAnalyticsCookies also expires cv_auth_flow", () => {
    const res = NextResponse.json({ ok: true });
    clearAuthAnalyticsCookies(res);
    expect(res.cookies.get(AUTH_FLOW_COOKIE)?.value).toBe("");
  });
});
