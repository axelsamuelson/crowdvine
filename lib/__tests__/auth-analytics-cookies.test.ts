import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest, NextResponse } from "next/server";
import {
  AUTH_ANALYTICS_COOKIE_MAX_AGE_SEC,
  AUTH_ANALYTICS_SESSION_COOKIE,
  AUTH_WALL_REASON_COOKIE,
  clearAuthAnalyticsCookiesClient,
  readAuthAnalyticsCookiesClient,
  setAuthAnalyticsCookies,
} from "@/lib/auth/auth-flow-cookies";
import {
  clearAuthAnalyticsCookies,
  readAuthAnalyticsCookiesFromRequest,
} from "@/lib/auth/finalize-signup";
import { readFileSync } from "node:fs";
import { join } from "node:path";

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

describe("auth analytics pairing cookies", () => {
  beforeEach(() => {
    installDocumentCookieMock();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("setAuthAnalyticsCookies writes 30min SameSite=Lax Secure cookies (no email)", () => {
    const jar = installDocumentCookieMock();
    // Re-install so we can spy writes — use a capturing setter.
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
      analyticsSessionId: "session_abc_123",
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
    void jar;
  });

  it("client read/clear round-trip", () => {
    setAuthAnalyticsCookies({
      analyticsSessionId: "session_client_xyz",
      wallReason: "login_required",
    });
    expect(readAuthAnalyticsCookiesClient()).toEqual({
      analyticsSessionId: "session_client_xyz",
      wallReason: "login_required",
    });
    clearAuthAnalyticsCookiesClient();
    expect(readAuthAnalyticsCookiesClient()).toEqual({
      analyticsSessionId: null,
      wallReason: null,
    });
  });

  it("server reads cookies from request (new-tab magic link)", () => {
    const req = new NextRequest("https://example.com/auth/callback", {
      headers: {
        cookie: `${AUTH_ANALYTICS_SESSION_COOKIE}=session_from_cookie; ${AUTH_WALL_REASON_COOKIE}=existing_account`,
      },
    });
    expect(readAuthAnalyticsCookiesFromRequest(req)).toEqual({
      analyticsSessionId: "session_from_cookie",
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

  it("wiring: send-link sets cookies; pkce/callback/auth-code-error/finalize read them", () => {
    const checkoutAuth = readFileSync(
      join(process.cwd(), "components/checkout/checkout-email-auth.tsx"),
      "utf8",
    );
    expect(checkoutAuth).toMatch(/setAuthAnalyticsCookies/);
    expect(checkoutAuth).toMatch(/getAnalyticsSessionId\(\)/);

    const finalizeRoute = readFileSync(
      join(process.cwd(), "app/api/auth/finalize-signup/route.ts"),
      "utf8",
    );
    expect(finalizeRoute).toMatch(/readAuthAnalyticsCookiesFromRequest/);
    expect(finalizeRoute).toMatch(/clearAuthAnalyticsCookies/);

    const callback = readFileSync(
      join(process.cwd(), "app/auth/callback/route.ts"),
      "utf8",
    );
    expect(callback).toMatch(/readAuthAnalyticsCookiesFromRequest/);
    expect(callback).toMatch(/analyticsSessionId:\s*analytics\.analyticsSessionId/);
    expect(callback).toMatch(/wallReason:\s*analytics\.wallReason/);

    const pkce = readFileSync(
      join(process.cwd(), "app/auth/pkce/page.tsx"),
      "utf8",
    );
    expect(pkce).toMatch(/readAuthAnalyticsCookiesClient/);
    expect(pkce).toMatch(/analytics_session_id/);
    expect(pkce).toMatch(/wall_reason/);
    expect(pkce).toMatch(/clearAuthAnalyticsCookiesClient/);

    const codeError = readFileSync(
      join(process.cwd(), "app/auth/auth-code-error/auth-code-error-client.tsx"),
      "utf8",
    );
    expect(codeError).toMatch(/setAuthAnalyticsCookies/);
    expect(codeError).toMatch(/readAuthAnalyticsCookiesClient/);
    expect(codeError).toMatch(/analytics_session_id/);
    expect(codeError).toMatch(/clearAuthAnalyticsCookiesClient/);
  });
});
