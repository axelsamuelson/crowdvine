import { beforeEach, describe, expect, it, vi } from "vitest";

const VALID_SESSION_A = "session_1730000000000_aaaaaa";
const VALID_SESSION_B = "session_1730000001000_bbbbbb";

function installBrowserStorage() {
  const ls = new Map<string, string>();
  const ss = new Map<string, string>();
  let cookieJar = "";

  vi.stubGlobal("localStorage", {
    getItem: (k: string) => (ls.has(k) ? ls.get(k)! : null),
    setItem: (k: string, v: string) => {
      ls.set(k, String(v));
    },
    removeItem: (k: string) => {
      ls.delete(k);
    },
    clear: () => ls.clear(),
  });
  vi.stubGlobal("sessionStorage", {
    getItem: (k: string) => (ss.has(k) ? ss.get(k)! : null),
    setItem: (k: string, v: string) => {
      ss.set(k, String(v));
    },
    removeItem: (k: string) => {
      ss.delete(k);
    },
    clear: () => ss.clear(),
  });
  vi.stubGlobal("document", {
    get referrer() {
      return "https://google.com/";
    },
    get cookie() {
      return cookieJar;
    },
    set cookie(v: string) {
      const [pair] = String(v).split(";");
      const eq = pair.indexOf("=");
      const name = pair.slice(0, eq);
      const value = pair.slice(eq + 1);
      const parts = cookieJar
        .split("; ")
        .filter(Boolean)
        .filter((p) => !p.startsWith(`${name}=`));
      parts.push(`${name}=${value}`);
      cookieJar = parts.join("; ");
    },
  });
  vi.stubGlobal("window", {
    location: { pathname: "/vin", search: "" },
  });

  return { ls, ss };
}

describe("is_returning_visitor stability", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.unstubAllGlobals();
  });

  it("stays false for every event in the first session (no mid-session flip)", async () => {
    const { ss } = installBrowserStorage();
    ss.set("analytics_session_id", VALID_SESSION_A);

    const { ensureVisitorIdentity, FIRST_SESSION_ID_KEY } = await import(
      "@/lib/analytics/visitor-identity"
    );

    const first = ensureVisitorIdentity();
    expect(first.isReturningVisitor).toBe(false);
    expect(first.isNewVisitor).toBe(true);
    expect(localStorage.getItem(FIRST_SESSION_ID_KEY)).toBe(VALID_SESSION_A);

    const second = ensureVisitorIdentity();
    const third = ensureVisitorIdentity();
    expect(second.isReturningVisitor).toBe(false);
    expect(third.isReturningVisitor).toBe(false);
    expect(second.isNewVisitor).toBe(true);
    expect(third.visitorId).toBe(first.visitorId);
  });

  it("is true for a later session of the same visitor_id", async () => {
    const { ss } = installBrowserStorage();
    ss.set("analytics_session_id", VALID_SESSION_A);

    const {
      ensureVisitorIdentity,
      VISITOR_ID_KEY,
      SESSION_RETURNING_KEY,
    } = await import("@/lib/analytics/visitor-identity");

    const firstSession = ensureVisitorIdentity();
    expect(firstSession.isReturningVisitor).toBe(false);
    const visitorId = firstSession.visitorId;
    expect(visitorId).toBeTruthy();

    // Simulate new tab / later visit: new session_id, clear sticky, keep localStorage.
    ss.set("analytics_session_id", VALID_SESSION_B);
    ss.delete(SESSION_RETURNING_KEY);

    const returning = ensureVisitorIdentity();
    expect(returning.visitorId).toBe(visitorId);
    expect(localStorage.getItem(VISITOR_ID_KEY)).toBe(visitorId);
    expect(returning.isReturningVisitor).toBe(true);
    expect(returning.isNewVisitor).toBe(false);

    // Sticky for the rest of the returning session
    expect(ensureVisitorIdentity().isReturningVisitor).toBe(true);
  });

  it("cleared storage looks like a new visitor (false for that new first session)", async () => {
    const { ls, ss } = installBrowserStorage();
    ss.set("analytics_session_id", VALID_SESSION_A);

    const { ensureVisitorIdentity } = await import(
      "@/lib/analytics/visitor-identity"
    );
    ensureVisitorIdentity();

    ls.clear();
    ss.clear();
    ss.set("analytics_session_id", VALID_SESSION_B);
    // cookies still may hold old values — wipe jar via document.cookie overwrite
    // Our stub rebuilds from writes; clear by resetting cookie property through new install:
    vi.unstubAllGlobals();
    installBrowserStorage();
    sessionStorage.setItem("analytics_session_id", VALID_SESSION_B);

    const again = ensureVisitorIdentity();
    expect(again.isReturningVisitor).toBe(false);
    expect(again.isNewVisitor).toBe(true);
  });

  it("legacy first_touch without first_session_id counts as returning", async () => {
    const { ss } = installBrowserStorage();
    ss.set("analytics_session_id", VALID_SESSION_B);

    const {
      FIRST_TOUCH_KEY,
      PRIOR_VISIT_SESSION_MARKER,
      FIRST_SESSION_ID_KEY,
      ensureVisitorIdentity,
    } = await import("@/lib/analytics/visitor-identity");

    localStorage.setItem(
      FIRST_TOUCH_KEY,
      JSON.stringify({
        first_landing_page: "/vin",
        first_seen_at: "2026-01-01T00:00:00.000Z",
        first_referrer: "",
        first_utm_source: null,
        first_utm_medium: null,
        first_utm_campaign: null,
        first_country: "SE",
        first_channel: "direct",
      }),
    );

    const result = ensureVisitorIdentity();
    expect(result.isReturningVisitor).toBe(true);
    expect(localStorage.getItem(FIRST_SESSION_ID_KEY)).toBe(
      PRIOR_VISIT_SESSION_MARKER,
    );
  });

  it("resolveIsReturningVisitor is sticky when sessionStorage already set", async () => {
    const { ss } = installBrowserStorage();
    ss.set("analytics_session_id", VALID_SESSION_A);
    ss.set("pact_session_is_returning", "1");

    const { resolveIsReturningVisitor } = await import(
      "@/lib/analytics/visitor-identity"
    );
    expect(resolveIsReturningVisitor()).toBe(true);
    // Even if first_session would say otherwise, sticky wins
    expect(
      resolveIsReturningVisitor({
        hadFirstTouchBeforeEnsure: false,
        currentSessionId: VALID_SESSION_A,
      }),
    ).toBe(true);
  });
});
